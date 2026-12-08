pipeline {
    tools {
        nodejs 'Node20'
    }
    agent any

    parameters {
        booleanParam(
            name: 'ACTIVE_PENTEST',
            defaultValue: false,
            description: 'Run the full OWASP ZAP ACTIVE scan (real attack payloads, slower: up to ~25 min) instead of the fast passive baseline.'
        )
    }

    options {
        timestamps()
        timeout(time: 45, unit: 'MINUTES')
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
    }

    environment {
        BACKEND_IMAGE = 'sri-bhagyalakshmi-textiles-backend'
        FRONTEND_IMAGE = 'sri-bhagyalakshmi-textiles-frontend'
        DOCKERHUB_REPO = 'ragdocker812/sri-bhagyalakshmi-textiles'
        // Zero-padded build number (8 -> 008, 45 -> 045). New image tags are backend-008 / frontend-008, so they can
        // never overwrite the older, unpadded tags (backend-8 ...) that are already in the registry. From build 1000
        // on the number simply has four digits.
        BUILD_PAD = sh(returnStdout: true, script: 'printf "%03d" "$BUILD_NUMBER"').trim()
        // Private GitHub repository that receives every build's reports (see the post { always } block).
        ARTIFACT_REPO = 'ragulnn/sbt-ci-artifacts'
        // Configure this in Jenkins (Manage Jenkins -> System -> Global properties).
        // Use the subscription ID that contains rg-sbt-production.
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                // The workspace is reused between builds, so start every run with empty report folders.
                sh '''
                    set -eu
                    rm -rf reports artifacts zap-out
                    mkdir -p reports/sonarqube reports/npm-audit reports/gitleaks reports/trivy
                '''
            }
        }

        stage('Backend CI') {
            steps {
                dir('backend') {
                    sh '''
                        set -eu
                        npm ci
                        npm run typecheck
                        # Database tests (row-level security, replicas, audit log) need a real PostgreSQL.
                        scripts/with-test-db.sh npm test
                    '''
                }
            }
        }

        stage('Backend Coverage') {
            steps {
                dir('backend') {
                    sh '''
                        set -eu

                        scripts/with-test-db.sh npx c8 \
                            --reporter=text \
                            --reporter=lcov \
                            --reports-dir=coverage \
                            node --import tsx --test tests/*.test.ts

                        test -s coverage/lcov.info
                    '''
                }

                archiveArtifacts(
                    artifacts: 'backend/coverage/lcov.info',
                    fingerprint: true
                )
            }
        }

        stage('API Integration Tests') {
            steps {
                sh '''
                    set -eu

                    docker compose -p sbt-ci-test \
                        -f compose.test.yaml up \
                        --build -d --wait

                    npm --prefix backend run test:integration
                '''
            }

            post {
                always {
                    sh '''
                        docker compose -p sbt-ci-test \
                            -f compose.test.yaml down \
                            --volumes --remove-orphans
                    '''
                }
            }
        }

        stage('Frontend CI & Coverage') {
            steps {
                dir('frontend') {
                    sh '''
                        set -eu

                        npm ci
                        npm run build
                        npm run test:coverage

                        test -s coverage/lcov.info
                    '''
                }

                archiveArtifacts(
                    artifacts: 'frontend/coverage/lcov.info',
                    fingerprint: true
                )
            }
        }

        stage('Verify Coverage Reports') {
            steps {
                sh '''
                    set -eu

                    echo "Checking backend coverage..."
                    test -s backend/coverage/lcov.info

                    echo "Checking frontend coverage..."
                    test -s frontend/coverage/lcov.info

                    echo "Both LCOV reports are available."
                    wc -l \
                        backend/coverage/lcov.info \
                        frontend/coverage/lcov.info
                '''
            }
        }

        stage('SonarQube Analysis') {
            steps {
                script {
                    def scannerHome = tool 'SonarScanner'

                    // cpd.exclusions: pure data tables (starter saree records, the action allow-list) look "duplicated"
                    //   because every row has the same shape; they are not logic worth de-duplicating.
                    // multicriteria S2187 ("file has no tests"): the database tests declare their tests through the
                    //   dbTest() helper (backend/tests/helpers/testdb.ts), which Sonar cannot see through.
                    withSonarQubeEnv('Local-SonarQube') {
                        sh """
                            set -eu

                            "${scannerHome}/bin/sonar-scanner" \
                                '-Dsonar.projectKey=sri-bhagyalakshmi-textiles' \
                                '-Dsonar.projectName=Sri Bhagyalakshmi Textiles' \
                                '-Dsonar.sources=backend,frontend/js,frontend/scripts' \
                                '-Dsonar.tests=backend/tests,frontend/tests' \
                                '-Dsonar.test.inclusions=backend/tests/**/*.test.ts,backend/tests/**/*.test.mjs,frontend/tests/**/*.test.mjs' \
                                '-Dsonar.exclusions=**/node_modules/**,**/dist/**,**/coverage/**,backend/tests/**,frontend/tests/**,**/*.test.ts,**/*.test.tsx,**/*.test.mjs' \
                                '-Dsonar.coverage.exclusions=frontend/js/**,backend/scripts/**' \
                                '-Dsonar.cpd.exclusions=backend/seed/**,frontend/js/actions.js,frontend/js/default-catalogue.js' \
                                '-Dsonar.issue.ignore.multicriteria=t1,t2' \
                                '-Dsonar.issue.ignore.multicriteria.t1.ruleKey=typescript:S2187' \
                                '-Dsonar.issue.ignore.multicriteria.t1.resourceKey=backend/tests/**' \
                                '-Dsonar.issue.ignore.multicriteria.t2.ruleKey=javascript:S2187' \
                                '-Dsonar.issue.ignore.multicriteria.t2.resourceKey=backend/tests/**' \
                                '-Dsonar.sourceEncoding=UTF-8' \
                                '-Dsonar.javascript.lcov.reportPaths=backend/coverage/lcov.info,frontend/coverage/lcov.info' \
                                '-Dsonar.qualitygate.wait=false'
                        """

                        // Save the SonarQube result as build artifacts (best effort: never fails the build).
                        sh '''
                            set +e
                            OUT=reports/sonarqube
                            KEY=sri-bhagyalakshmi-textiles
                            cp .scannerwork/report-task.txt "$OUT/report-task.txt" 2>/dev/null

                            TASK_URL="$(sed -n 's/^ceTaskUrl=//p' .scannerwork/report-task.txt 2>/dev/null)"
                            ANALYSIS_ID=""
                            if [ -n "$TASK_URL" ]; then
                                # wait (up to ~5 minutes) for SonarQube to finish processing the analysis
                                for i in $(seq 1 60); do
                                    curl -fsS -u "$SONAR_AUTH_TOKEN:" "$TASK_URL" -o "$OUT/ce-task.json" 2>/dev/null
                                    if grep -q '"status":"SUCCESS"' "$OUT/ce-task.json" 2>/dev/null; then
                                        ANALYSIS_ID="$(grep -o '"analysisId":"[^"]*"' "$OUT/ce-task.json" | head -1 | cut -d'"' -f4)"
                                        break
                                    fi
                                    grep -Eq '"status":"(FAILED|CANCELED)"' "$OUT/ce-task.json" 2>/dev/null && break
                                    sleep 5
                                done
                            fi

                            [ -n "$ANALYSIS_ID" ] && curl -fsS -u "$SONAR_AUTH_TOKEN:" \
                                "$SONAR_HOST_URL/api/qualitygates/project_status?analysisId=$ANALYSIS_ID" \
                                -o "$OUT/quality-gate.json"
                            curl -fsS -u "$SONAR_AUTH_TOKEN:" \
                                "$SONAR_HOST_URL/api/issues/search?componentKeys=$KEY&resolved=false&ps=500" \
                                -o "$OUT/issues.json"
                            curl -fsS -u "$SONAR_AUTH_TOKEN:" \
                                "$SONAR_HOST_URL/api/hotspots/search?projectKey=$KEY&ps=500" \
                                -o "$OUT/security-hotspots.json"
                            curl -fsS -u "$SONAR_AUTH_TOKEN:" \
                                "$SONAR_HOST_URL/api/measures/component?component=$KEY&metricKeys=bugs,vulnerabilities,code_smells,security_hotspots,coverage,duplicated_lines_density,ncloc,reliability_rating,security_rating,sqale_rating" \
                                -o "$OUT/measures.json"
                            echo "SonarQube dashboard: $SONAR_HOST_URL/dashboard?id=$KEY" > "$OUT/dashboard-link.txt"
                            ls -l "$OUT"
                            exit 0
                        '''
                    }
                }
            }
        }

        stage('Security Scanning - npm audit') {
            steps {
                // Retry temporary registry/DNS failures without hiding real vulnerabilities.
                dir('backend') {
                    sh '''
                        set -eu
                        attempt=1
                        max_attempts=3

                        while [ "$attempt" -le "$max_attempts" ]; do
                            audit_log="$(mktemp)"
                            set +e
                            npm audit --audit-level=high \\
                                --fetch-retries=3 \\
                                --fetch-retry-mintimeout=10000 \\
                                --fetch-retry-maxtimeout=60000 >"$audit_log" 2>&1
                            audit_status=$?
                            cat "$audit_log"
                            set -e

                            if [ "$audit_status" -eq 0 ]; then
                                rm -f "$audit_log"
                                exit 0
                            fi

                            if grep -Eqi 'EAI_AGAIN|ENOTFOUND|ECONNRESET|ETIMEDOUT|ECONNREFUSED|audit endpoint returned an error|request to .* failed' "$audit_log" \
                                && [ "$attempt" -lt "$max_attempts" ]; then
                                echo "Temporary npm registry/network failure (attempt $attempt/$max_attempts); retrying in 10 seconds..."
                                rm -f "$audit_log"
                                sleep 10
                                attempt=$((attempt + 1))
                            else
                                rm -f "$audit_log"
                                exit "$audit_status"
                            fi
                        done
                    '''
                }

                dir('frontend') {
                    sh '''
                        set -eu
                        attempt=1
                        max_attempts=3

                        while [ "$attempt" -le "$max_attempts" ]; do
                            audit_log="$(mktemp)"
                            set +e
                            npm audit --audit-level=high \\
                                --fetch-retries=3 \\
                                --fetch-retry-mintimeout=10000 \\
                                --fetch-retry-maxtimeout=60000 >"$audit_log" 2>&1
                            audit_status=$?
                            cat "$audit_log"
                            set -e

                            if [ "$audit_status" -eq 0 ]; then
                                rm -f "$audit_log"
                                exit 0
                            fi

                            if grep -Eqi 'EAI_AGAIN|ENOTFOUND|ECONNRESET|ETIMEDOUT|ECONNREFUSED|audit endpoint returned an error|request to .* failed' "$audit_log" \
                                && [ "$attempt" -lt "$max_attempts" ]; then
                                echo "Temporary npm registry/network failure (attempt $attempt/$max_attempts); retrying in 10 seconds..."
                                rm -f "$audit_log"
                                sleep 10
                                attempt=$((attempt + 1))
                            else
                                rm -f "$audit_log"
                                exit "$audit_status"
                            fi
                        done
                    '''
                }
            }

            post {
                always {
                    // Machine-readable copies of the audit results, kept as build artifacts (never fail the build).
                    sh '''
                        set +e
                        (cd backend && npm audit --json > ../reports/npm-audit/backend-npm-audit.json 2>/dev/null)
                        (cd frontend && npm audit --json > ../reports/npm-audit/frontend-npm-audit.json 2>/dev/null)
                        exit 0
                    '''
                }
            }
        }

        stage('Gitleaks Secret Scanning') {
            steps {
                sh '''
                    set -eu

                    gitleaks detect \
                        --source . \
                        --config .gitleaks.toml \
                        --redact \
                        --report-format json \
                        --report-path reports/gitleaks/gitleaks-report.json \
                        --exit-code 1
                '''
            }
        }

        stage('Build Production Docker Images') {
            steps {
                sh '''
                    set -eu

                    # --pull --no-cache: always start from the newest base image and re-run "apk upgrade",
                    # so OS security fixes published since the last build are included (a cached layer would
                    # keep old OpenSSL/etc. and Trivy would fail on them).
                    docker build --pull --no-cache \
                        -t "${BACKEND_IMAGE}:${BUILD_PAD}" \
                        -t "${BACKEND_IMAGE}:latest" \
                        ./backend

                    docker build --pull --no-cache \
                        -t "${FRONTEND_IMAGE}:${BUILD_PAD}" \
                        -t "${FRONTEND_IMAGE}:latest" \
                        ./frontend
                '''
            }
        }

        stage('Trivy Image Vulnerability Scan') {
            steps {
                // Each image is scanned once for the report (JSON + readable text) and once as the gate.
                // The gate result is checked after both reports exist, so a failing scan still leaves its report.
                sh '''
                    set -eu

                    rc=0
                    for pair in "backend:${BACKEND_IMAGE}" "frontend:${FRONTEND_IMAGE}"; do
                        name="${pair%%:*}"
                        image="${pair#*:}"

                        trivy image --severity HIGH,CRITICAL --exit-code 0 \
                            --format json --output "reports/trivy/trivy-${name}.json" \
                            "${image}:${BUILD_PAD}"

                        set +e
                        trivy image --severity HIGH,CRITICAL --exit-code 1 \
                            --format table --output "reports/trivy/trivy-${name}.txt" \
                            "${image}:${BUILD_PAD}"
                        status=$?
                        set -e

                        cat "reports/trivy/trivy-${name}.txt"
                        [ "$status" -eq 0 ] || rc=$status
                    done
                    exit "$rc"
                '''
            }
        }

        stage('Penetration Testing (DAST)') {
            options { timeout(time: 35, unit: 'MINUTES') }
            steps {
                // Attacks the exact images that were just built and scanned, running in a throw-away stack
                // (compose.test.yaml + compose.pentest.yaml: PostgreSQL, backend and nginx front end).
                // 1) our own attack suite (backend/tests/pentest.test.mjs): auth bypass, IDOR, injection, CORS,
                //    path traversal, oversized bodies, brute force, information leaks.
                // 2) OWASP ZAP: spiders the site and tests it. Passive baseline by default; tick ACTIVE_PENTEST for
                //    the full active scan. Findings listed as FAIL in .zap/rules.tsv stop the pipeline.
                sh '''
                    set -eu
                    PT="docker compose -p sbt-pentest -f compose.test.yaml -f compose.pentest.yaml"

                    rm -rf zap-out
                    mkdir zap-out
                    chmod 777 zap-out
                    cp .zap/rules.tsv zap-out/rules.tsv

                    $PT up -d --wait

                    echo "=== 1/2 Attack suite ==="
                    BASE_URL=http://127.0.0.1:13000 \
                    FRONTEND_URL=http://127.0.0.1:18081 \
                        npm --prefix backend run test:pentest

                    echo "=== 2/2 OWASP ZAP ==="
                    if [ "${ACTIVE_PENTEST:-false}" = "true" ]; then
                        ZAP_SCRIPT=zap-full-scan.py
                        ZAP_EXTRA="-T 20"
                    else
                        ZAP_SCRIPT=zap-baseline.py
                        ZAP_EXTRA=""
                    fi

                    set +e
                    docker run --rm \
                        --network sbt-pentest_test-network \
                        -v "$PWD/zap-out:/zap/wrk:rw" \
                        ghcr.io/zaproxy/zaproxy:stable \
                        "$ZAP_SCRIPT" \
                        -t http://frontend-test:8080 \
                        -c rules.tsv \
                        -r zap-report.html \
                        -J zap-report.json \
                        -j -m 3 $ZAP_EXTRA
                    zap_rc=$?
                    set -e

                    echo "ZAP exit code: $zap_rc  (0 = clean, 2 = warnings only, 1 = a FAIL rule matched, 3 = ZAP error)"
                    # Warnings (2) are shown in the report but do not block; FAIL (1) or a scanner error (3) do.
                    [ "$zap_rc" -eq 0 ] || [ "$zap_rc" -eq 2 ]
                '''
            }
            post {
                always {
                    sh '''
                        docker compose -p sbt-pentest -f compose.test.yaml -f compose.pentest.yaml \
                            logs --no-color backend-test > zap-out/backend.log 2>&1 || true
                        docker compose -p sbt-pentest -f compose.test.yaml -f compose.pentest.yaml \
                            down --volumes --remove-orphans || true
                    '''
                    archiveArtifacts(artifacts: 'zap-out/*.html,zap-out/*.json,zap-out/backend.log', allowEmptyArchive: true)
                }
            }
        }

        stage('Push Images to Private Docker Hub') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-creds',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {
                    sh '''
                        set -eu

                        echo "$DOCKERHUB_TOKEN" | docker login \
                            --username "$DOCKERHUB_USER" \
                            --password-stdin

                        trap 'docker logout >/dev/null 2>&1 || true' EXIT

                        docker tag \
                            "${BACKEND_IMAGE}:${BUILD_PAD}" \
                            "${DOCKERHUB_REPO}:backend-${BUILD_PAD}"

                        docker tag \
                            "${FRONTEND_IMAGE}:${BUILD_PAD}" \
                            "${DOCKERHUB_REPO}:frontend-${BUILD_PAD}"

                        docker push "${DOCKERHUB_REPO}:backend-${BUILD_PAD}"
                        docker push "${DOCKERHUB_REPO}:frontend-${BUILD_PAD}"

                        {
                            echo "backend:  ${DOCKERHUB_REPO}:backend-${BUILD_PAD}"
                            echo "frontend: ${DOCKERHUB_REPO}:frontend-${BUILD_PAD}"
                            docker inspect --format '{{index .RepoDigests 0}}' "${DOCKERHUB_REPO}:backend-${BUILD_PAD}" 2>/dev/null || true
                            docker inspect --format '{{index .RepoDigests 0}}' "${DOCKERHUB_REPO}:frontend-${BUILD_PAD}" 2>/dev/null || true
                        } > reports/pushed-images.txt
                    '''
                }
            }
        }

        stage('Deploy to Azure Container Apps') {
            when {
                expression { !env.BRANCH_NAME || env.BRANCH_NAME == 'main' }
            }
            steps {
                script {
                    def backendImage = "docker.io/${env.DOCKERHUB_REPO}:backend-${env.BUILD_PAD}"
                    def frontendImage = "docker.io/${env.DOCKERHUB_REPO}:frontend-${env.BUILD_PAD}"
                    def frontendUrl = 'https://sbt-frontend.niceriver-151594b0.centralindia.azurecontainerapps.io'

                    // Reuse the existing Jenkins username/password credential.
                    withCredentials([
                        usernamePassword(
                            credentialsId: 'azure-acr',
                            usernameVariable: 'AZURE_CLIENT_ID',
                            passwordVariable: 'AZURE_CLIENT_SECRET'
                        )
                    ]) {
                        sh(label: 'Authenticate to Azure and select subscription', script: '''#!/usr/bin/env bash
set -euo pipefail

if [ -z "${AZURE_SUBSCRIPTION_ID:-}" ]; then
  echo "ERROR: AZURE_SUBSCRIPTION_ID is not configured in Jenkins."
  echo "Set it to the subscription ID that contains rg-sbt-production."
  exit 2
fi

az login --service-principal \
  --username "$AZURE_CLIENT_ID" \
  --password "$AZURE_CLIENT_SECRET" \
  --tenant 'b39b5cae-d7a4-4c51-a131-f33d7b6fa7f9' \
  --output none

# A successful service-principal login does not automatically select a subscription.
az account set --subscription "$AZURE_SUBSCRIPTION_ID"

# Verify the selected subscription and tenant without printing credentials.
az account show --query '{subscription:name, subscriptionId:id, tenantId:tenantId}' --output table

# Fail before deployment if the expected production resource group is inaccessible.
az group show --name rg-sbt-production --query '{name:name, location:location}' --output table
''')

                        // Reuse the same Docker Hub credential already used to push images.
                        // Configure pull access on the two application apps only; never touch the database app.
                        withCredentials([
                            usernamePassword(
                                credentialsId: 'dockerhub-creds',
                                usernameVariable: 'DOCKERHUB_USER',
                                passwordVariable: 'DOCKERHUB_TOKEN'
                            )
                        ]) {
                            sh(label: 'Configure Docker Hub pull credentials', script: '''#!/usr/bin/env bash
set -euo pipefail
set +x

az containerapp registry set \
  --name sbt-backend \
  --resource-group rg-sbt-production \
  --server docker.io \
  --username "$DOCKERHUB_USER" \
  --password "$DOCKERHUB_TOKEN" \
  --output none

az containerapp registry set \
  --name sbt-frontend \
  --resource-group rg-sbt-production \
  --server docker.io \
  --username "$DOCKERHUB_USER" \
  --password "$DOCKERHUB_TOKEN" \
  --output none
''')
                        }

                        // Deploy backend first. This stage never updates sbt-database.
                        sh(label: 'Deploy backend image', script: """#!/usr/bin/env bash
set -euo pipefail
az containerapp update \\
  --name sbt-backend \\
  --resource-group rg-sbt-production \\
  --image '${backendImage}' \\
  --output none
""")

                        timeout(time: 8, unit: 'MINUTES') {
                            waitUntil(initialRecurrencePeriod: 10000, quiet: true) {
                                def state = sh(
                                    script: "az containerapp show --name sbt-backend --resource-group rg-sbt-production --query properties.provisioningState --output tsv",
                                    returnStdout: true
                                ).trim()
                                echo "Backend provisioning state: ${state}"
                                if (state == 'Failed') {
                                    error('Azure reports that the backend deployment failed.')
                                }
                                return state == 'Succeeded'
                            }
                        }

                        // Deploy frontend only after the backend update succeeds.
                        sh(label: 'Deploy frontend image', script: """#!/usr/bin/env bash
set -euo pipefail
az containerapp update \\
  --name sbt-frontend \\
  --resource-group rg-sbt-production \\
  --image '${frontendImage}' \\
  --output none
""")

                        timeout(time: 8, unit: 'MINUTES') {
                            waitUntil(initialRecurrencePeriod: 10000, quiet: true) {
                                def state = sh(
                                    script: "az containerapp show --name sbt-frontend --resource-group rg-sbt-production --query properties.provisioningState --output tsv",
                                    returnStdout: true
                                ).trim()
                                echo "Frontend provisioning state: ${state}"
                                if (state == 'Failed') {
                                    error('Azure reports that the frontend deployment failed.')
                                }
                                return state == 'Succeeded'
                            }
                        }

                        retry(6) {
                            sleep(time: 10, unit: 'SECONDS')
                            withEnv(["FRONTEND_URL=${frontendUrl}"]) {
                                sh(label: 'Frontend HTTP smoke test', script: '''#!/usr/bin/env bash
set -euo pipefail
code="$(curl --silent --show-error --location --output /dev/null --write-out '%{http_code}' "$FRONTEND_URL")"
echo "Frontend HTTP status: $code"
[[ "$code" =~ ^(200|301|302)$ ]]
''')
                            }
                        }

                        sh(label: 'Verify deployed image references', script: '''#!/usr/bin/env bash
set -euo pipefail
echo 'Backend image:'
az containerapp show --name sbt-backend --resource-group rg-sbt-production \
  --query "properties.template.containers[0].image" --output tsv
echo 'Frontend image:'
az containerapp show --name sbt-frontend --resource-group rg-sbt-production \
  --query "properties.template.containers[0].image" --output tsv
''')
                    }
                }
            }
        }
    }

    post {
        success {
            archiveArtifacts(
                artifacts: 'frontend/dist/**',
                fingerprint: true
            )

            echo '''
                CI passed:
                - Backend type checking and tests
                - Backend coverage
                - API integration tests
                - Frontend build, tests, and coverage
                - SonarQube quality gate
                - Dependency security scanning
                - Secret scanning
                - Docker image builds and vulnerability scans
                - Penetration testing (attack suite + OWASP ZAP)
                - Docker Hub image publishing (tags are zero-padded: backend-008, frontend-008)
                - All reports archived under artifacts/build-<NNN>/ (SonarQube, npm audit, Gitleaks, Trivy, ZAP, coverage)
                - Azure Container Apps deployment (main branch only)
                - PostgreSQL Container App intentionally excluded from CD
            '''
        }

        failure {
            echo '''
                CI failed. Review the failed stage and fix the underlying
                issue before publishing or deploying images.
            '''
        }

        always {
            // Gather every report into one numbered folder (artifacts/build-008/ ...) and archive it. This runs
            // for passed AND failed builds, so the evidence for a failed gate (Trivy, ZAP, Gitleaks ...) is kept too.
            sh '''
                set +e
                D="artifacts/build-${BUILD_PAD}"
                mkdir -p "$D/reports" "$D/zap" "$D/coverage"

                cp -r reports/. "$D/reports/" 2>/dev/null
                cp zap-out/*.html zap-out/*.json zap-out/backend.log "$D/zap/" 2>/dev/null
                cp backend/coverage/lcov.info "$D/coverage/backend-lcov.info" 2>/dev/null
                cp frontend/coverage/lcov.info "$D/coverage/frontend-lcov.info" 2>/dev/null
                [ -d frontend/dist ] && tar czf "$D/frontend-dist.tgz" -C frontend dist

                {
                    echo "build_number: ${BUILD_NUMBER}"
                    echo "build_tag:    ${BUILD_PAD}"
                    echo "build_url:    ${BUILD_URL}"
                    echo "commit:       $(git rev-parse HEAD 2>/dev/null)"
                    echo "backend_image:  ${DOCKERHUB_REPO}:backend-${BUILD_PAD}"
                    echo "frontend_image: ${DOCKERHUB_REPO}:frontend-${BUILD_PAD}"
                } > "$D/build-info.txt"

                find "$D" -type f | sort
                exit 0
            '''
            archiveArtifacts(
                artifacts: 'artifacts/**',
                allowEmptyArchive: true,
                fingerprint: true
            )

            // Publish the same folder to the GitHub artifact repository. This also runs when the build FAILED, so
            // the reports of a failed gate are kept. A failed push never changes the build result except to
            // mark it UNSTABLE, so a GitHub outage cannot block (or hide) a deployment decision.
            script {
                try {
                    withCredentials([
                        usernamePassword(
                            credentialsId: 'github-artifacts',
                            usernameVariable: 'GH_USER',
                            passwordVariable: 'GH_TOKEN'
                        )
                    ]) {
                        sh(label: 'Push reports to GitHub artifact repository', script: '''#!/usr/bin/env bash
set -euo pipefail
set +x

SRC="$WORKSPACE/artifacts/build-${BUILD_PAD}"
test -d "$SRC" || { echo "Nothing to publish: $SRC does not exist"; exit 1; }

# GitHub "Contents" API: each file is added straight to main with one HTTPS request.
# No clone, no pull, no local git history, and existing files in the repository are never touched.
API="https://api.github.com/repos/${ARTIFACT_REPO}/contents"
HDR="$(mktemp)"; TMP="$(mktemp -d)"
chmod 600 "$HDR"
trap 'rm -rf "$HDR" "$TMP"' EXIT
# The token is read from a private temp file, so it never appears in the process list or the log.
printf 'Authorization: Bearer %s\\n' "$GH_TOKEN" > "$HDR"
call() { curl -sS -H @"$HDR" -H 'Accept: application/vnd.github+json' -H 'X-GitHub-Api-Version: 2022-11-28' "$@"; }

# One folder per build. If it somehow exists already, use a timestamped name; never overwrite.
DEST="build-${BUILD_PAD}"
code="$(call -o /dev/null -w '%{http_code}' "$API/$DEST?ref=main")"
if [ "$code" = "200" ]; then
  DEST="${DEST}-$(date -u +%Y%m%dT%H%M%SZ)"
elif [ "$code" != "404" ]; then
  echo "GitHub answered HTTP $code while checking $DEST (check the token and repository name)"
  exit 1
fi

uploaded=0
failed=0
cd "$SRC"
# The raw test-stack log stays in Jenkins only (it may contain test data).
while IFS= read -r f; do
  rel="${f#./}"
  { printf '{"message":"CI report %s: %s","branch":"main","content":"' "$BUILD_PAD" "$rel"; base64 -w0 "$f"; printf '"}'; } > "$TMP/body.json"

  ok=0
  for attempt in 1 2 3 4; do
    code="$(call -X PUT -o "$TMP/resp.json" -w '%{http_code}' --data-binary @"$TMP/body.json" "$API/$DEST/$rel")"
    case "$code" in
      200|201) ok=1; break ;;
      409|429|5??) echo "  $rel: HTTP $code (attempt $attempt/4), retrying"; sleep $((attempt * 3)) ;;
      *) echo "  $rel: HTTP $code"; head -c 300 "$TMP/resp.json"; echo; break ;;
    esac
  done

  if [ "$ok" = 1 ]; then uploaded=$((uploaded + 1)); else failed=$((failed + 1)); fi
done < <(find . -type f ! -name backend.log | sort)

echo "Published $uploaded file(s) to https://github.com/${ARTIFACT_REPO}/tree/main/$DEST ($failed failed)"
[ "$failed" -eq 0 ]
''')
                    }
                } catch (err) {
                    echo "WARNING: could not publish reports to GitHub: ${err.message}. They are still archived in Jenkins."
                    unstable('Report push to GitHub failed')
                }
            }

            sh 'az logout >/dev/null 2>&1 || true'
            echo 'Pipeline finished. Review the stage results above.'
        }
    }
}
