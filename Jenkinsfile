
pipeline {
    agent any

    tools {
        nodejs 'Node20'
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
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Verify Build Environment') {
            steps {
                sh '''
                    set -eu

                    echo "Checking Node.js..."
                    node --version

                    echo "Checking npm..."
                    npm --version

                    echo "Checking Docker..."
                    docker --version

                    echo "Checking Docker Compose..."
                    docker compose version

                    echo "Checking Trivy..."
                    trivy --version

                    echo "Checking Gitleaks..."
                    gitleaks version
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
                        npm test
                    '''
                }
            }
        }

        stage('Backend Coverage') {
            steps {
                dir('backend') {
                    sh '''
                        set -eu

                        npx c8 \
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
                            --volumes --remove-orphans || true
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

                    withSonarQubeEnv('Local-SonarQube') {
                        sh """
                            set -eu

                            "${scannerHome}/bin/sonar-scanner" \
                                '-Dsonar.projectKey=sri-bhagyalakshmi-textiles' \
                                '-Dsonar.projectName=Sri Bhagyalakshmi Textiles' \
                                '-Dsonar.sources=backend,frontend/src' \
                                '-Dsonar.tests=backend/tests,frontend/src' \
                                '-Dsonar.test.inclusions=backend/tests/**/*.test.ts,backend/tests/**/*.test.mjs,frontend/src/**/*.test.ts,frontend/src/**/*.test.tsx' \
                                '-Dsonar.exclusions=**/node_modules/**,**/dist/**,**/coverage/**,backend/tests/**,**/*.test.ts,**/*.test.tsx,**/*.test.mjs' \
                                '-Dsonar.sourceEncoding=UTF-8' \
                                '-Dsonar.javascript.lcov.reportPaths=backend/coverage/lcov.info,frontend/coverage/lcov.info' \
                                '-Dsonar.qualitygate.wait=true'
                        """
                    }
                }
            }
        }

        stage('Security Scanning - npm audit') {
            steps {
                dir('backend') {
                    sh '''
                        set -eu

                        attempt=1
                        max_attempts=3

                        while [ "$attempt" -le "$max_attempts" ]; do
                            audit_log="$(mktemp)"

                            set +e
                            npm audit --audit-level=high \
                                --fetch-retries=3 \
                                --fetch-retry-mintimeout=10000 \
                                --fetch-retry-maxtimeout=60000 \
                                >"$audit_log" 2>&1

                            audit_status=$?
                            cat "$audit_log"
                            set -e

                            if [ "$audit_status" -eq 0 ]; then
                                rm -f "$audit_log"
                                exit 0
                            fi

                            if grep -Eqi \
                                'EAI_AGAIN|ENOTFOUND|ECONNRESET|ETIMEDOUT|ECONNREFUSED|audit endpoint returned an error|request to .* failed' \
                                "$audit_log" && [ "$attempt" -lt "$max_attempts" ]; then

                                echo "Network error. Retrying..."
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
                            npm audit --audit-level=high \
                                --fetch-retries=3 \
                                --fetch-retry-mintimeout=10000 \
                                --fetch-retry-maxtimeout=60000 \
                                >"$audit_log" 2>&1

                            audit_status=$?
                            cat "$audit_log"
                            set -e

                            if [ "$audit_status" -eq 0 ]; then
                                rm -f "$audit_log"
                                exit 0
                            fi

                            if grep -Eqi \
                                'EAI_AGAIN|ENOTFOUND|ECONNRESET|ETIMEDOUT|ECONNREFUSED|audit endpoint returned an error|request to .* failed' \
                                "$audit_log" && [ "$attempt" -lt "$max_attempts" ]; then

                                echo "Network error. Retrying..."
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
        }

        stage('Gitleaks Secret Scanning') {
            steps {
                sh '''
                    set -eu

                    gitleaks detect \
                        --source . \
                        --config .gitleaks.toml \
                        --redact \
                        --exit-code 1
                '''
            }
        }

        stage('Build Production Docker Images') {
            steps {
                sh '''
                    set -eu

                    echo "Building backend image..."

                    docker build \
                        -t "${BACKEND_IMAGE}:${BUILD_NUMBER}" \
                        -t "${BACKEND_IMAGE}:latest" \
                        ./backend

                    echo "Building frontend image..."

                    docker build \
                        -t "${FRONTEND_IMAGE}:${BUILD_NUMBER}" \
                        -t "${FRONTEND_IMAGE}:latest" \
                        ./frontend

                    echo "Docker images built successfully."

                    docker images | grep 'sri-bhagyalakshmi-textiles'
                '''
            }
        }

        stage('Trivy Image Vulnerability Scan') {
            steps {
                sh '''
                    set -eu

                    echo "Scanning backend image..."

                    trivy image \
                        --severity HIGH,CRITICAL \
                        --exit-code 1 \
                        "${BACKEND_IMAGE}:${BUILD_NUMBER}"

                    echo "Scanning frontend image..."

                    trivy image \
                        --severity HIGH,CRITICAL \
                        --exit-code 1 \
                        "${FRONTEND_IMAGE}:${BUILD_NUMBER}"

                    echo "Both image scans passed."
                '''
            }
        }

        // Intentionally disabled during CI testing.
        stage('Push Images to Docker Hub - DISABLED') {
            when {
                expression { false }
            }
            steps {
                echo 'Docker Hub publishing is disabled.'
            }
        }

        // Intentionally disabled during CI testing.
        stage('Deploy to Azure Container Apps - DISABLED') {
            when {
                expression { false }
            }
            steps {
                echo 'Azure deployment is disabled.'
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
                CI AND SECURITY TESTING PASSED:

                - Backend type checking
                - Backend unit tests
                - Backend coverage
                - API integration tests
                - Frontend build
                - Frontend tests and coverage
                - SonarQube quality gate
                - npm dependency audit
                - Gitleaks secret scanning
                - Docker image builds
                - Trivy image vulnerability scans

                Docker Hub push: DISABLED
                Azure deployment: DISABLED

                No production deployment was performed.
            '''
        }

        failure {
            echo '''
                CI OR SECURITY TESTING FAILED.

                Check the failed stage in Jenkins.
                Fix the underlying issue before continuing.
            '''
        }

        always {
            echo 'Pipeline testing completed.'
        }
    }
}
