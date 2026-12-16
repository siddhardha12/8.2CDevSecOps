# Jenkins CI and DevSecOps - Task 6.1C

This repository contains the intentionally vulnerable [Snyk Goof sample](https://github.com/snyk-labs/nodejs-goof), copied with its original history and Apache-2.0 license. It is used for the SIT223/SIT753 credit assessment. Do not use it for a production service.

The task sheet explicitly names the repository `8.2CDevSecOps`, although the supplied task sheet is `6.1c.pdf`.

## Jenkins jobs

Configure each as **Pipeline script from SCM**, Git, this repository, branch `*/main`, and **Lightweight checkout disabled**. Run once manually to initialize the job and its SCM polling. Subsequent new commits are detected every minute.

| Job | Script path | Purpose |
| --- | --- | --- |
| `6.1C-Part1-GitHub-Mock` | `Jenkinsfile.mock` | Seven echo-only stages describe tasks and suitable tools. No actual build or deployment occurs in these stages. |
| `6.1C-DevSecOps` | `Jenkinsfile` | Real checkout, npm dependency installation, upstream test command, attempted coverage command and npm vulnerability audit. |

The real pipeline requires Node.js, npm and Git on the Jenkins agent. It works with Windows `bat` or Unix `sh`. `ci/run-npm.js` captures the actual command output, npm exits, audit JSON and explicit verdicts in archived `logs/` artifacts. Dependency installation and scan infrastructure errors fail the pipeline.

The upstream `npm test` script is `snyk test`. Without Snyk authentication, this command may be unavailable; this is clearly recorded as `NOT_A_PASS`. The upstream project has no `coverage` script, so no coverage report is claimed. The task sheet explicitly permits these commands to fail while the pipeline continues. Expected limitations make those stages yellow while preserving the sheet's continuation behavior. `npm audit` findings are retained and are never described as a clean security result.

The seven mock stages use Maven; JUnit 5 with Surefire/Failsafe; SonarQube Scanner; OWASP Dependency-Check; CodeDeploy with EC2 for staging; Postman CLI for staging integration checks; and CodeDeploy with EC2 for production.

## Submission

Submit one PDF with three accessible video links: Part 1 Task 1 (30-45 seconds), Part 1 Task 2 (30-45 seconds), and exactly one chosen Part 2 extension (about one minute). Each recording needs sound and the student's spoken full name and student ID at its beginning. The tutor must have permission to view each recording. Source code and archived Jenkins evidence support the demos; they do not replace the required videos.
