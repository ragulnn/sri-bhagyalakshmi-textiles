# Previous React/Vite storefront (reference only)

This is the complete previous frontend, kept exactly as it was (source, tests, configs, lockfile). It is **not**
built, tested, scanned or deployed by the Jenkins pipeline or by Docker Compose; the live storefront is `../frontend`.
It does not contain the Content-Security-Policy / event-dispatcher changes made to `../frontend`.

To run its own tests: `cd frontend-react-legacy && npm ci && npm test`.
Delete this folder whenever you no longer need it.
