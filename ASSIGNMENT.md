# Jenkins CI and DevSecOps - Task 6.1C

This repository contains the intentionally vulnerable [Snyk Goof sample](https://github.com/snyk-labs/nodejs-goof), copied with its original history and Apache-2.0 license. It is used for the SIT223/SIT753 credit assessment. Do not use it for a production service.

The task sheet explicitly names the repository `8.2CDevSecOps`, although the supplied task sheet is `6.1c.pdf`.

## Jenkins jobs

Configure each as **Pipeline script from SCM**, Git, this repository, branch `*/main`, and **Lightweight checkout disabled**. Run once manually to initialize the job and its SCM polling. Subsequent new commits are detected every minute.

| Job | Script path | Purpose |
| --- | --- | --- |
| `6.1C-Part1-GitHub-Mock` | `Jenkinsfile.mock` | Seven echo-only stages describe tasks and suitable tools. No actual build or deployment occurs in these stages. |
| `6.1C-DevSecOps` | `Jenkinsfile` | Real checkout, npm dependency installation, upstream test command, attempted coverage command, npm vulnerability audit and stage-end emails. |

The real pipeline requires Node.js, npm and Git on the Jenkins agent. It works with Windows `bat` or Unix `sh`. `ci/run-npm.js` captures the actual command output, npm exits, audit JSON and explicit verdicts in archived `logs/` artifacts. Dependency installation, npm audit infrastructure errors and unconfirmed email sends fail the pipeline. Test and coverage command failures continue to the independent audit as permitted by the task sheet, with their failed outcomes retained and their Jenkins stages marked unstable.

The upstream `npm test` script is `snyk test`. Without Snyk authentication, this command may be unavailable; this is clearly recorded as `NOT_A_PASS`. The upstream project has no `coverage` script, so no coverage report is claimed. Other test or coverage execution failures retain the `INFRASTRUCTURE_OR_COMMAND_FAILURE` verdict and a `FAILURE (COMMAND_FAILURE)` test email. The task sheet explicitly permits these commands to fail while the pipeline continues. `npm audit` findings are retained and are never described as a clean security result.

The seven mock stages use Maven; JUnit 5 with Surefire/Failsafe; SonarQube Scanner; OWASP Dependency-Check; CodeDeploy with EC2 for staging; Postman CLI for staging integration checks; and CodeDeploy with EC2 for production.

## Selected Part 2: Extended Email notifications

Part 2 Task 2 is the selected extension. Configure Jenkins **Manage Jenkins > System > Extended E-mail Notification** with an SMTP service you control. Set the security job's `NOTIFY_EMAIL` recipient or the controller global environment value `ASSIGNMENT_NOTIFY_EMAIL`, which is the fallback for automatic builds. Store the recipient and SMTP credentials in Jenkins configuration rather than committing them to this repository.

The pipeline sends a status message with stage log attachments at the end of **Run Tests** and **NPM Audit (Security Scan)** using the [Email Extension plugin](https://plugins.jenkins.io/email-ext/) and its [`emailext` Pipeline step](https://www.jenkins.io/doc/pipeline/steps/email-ext/). Messages must identify the build and their stage's actual result. The test notification must not turn an unavailable Snyk test into a claimed pass. The audit notification must retain reported vulnerabilities even when the scan command completed normally.

Test the workflow with a few commits pushed to GitHub. Verify SCM-triggered builds and open both received stage messages and their attached logs for matching build numbers. A send attempt in a console log is insufficient to prove receipt. A local SMTP capture can validate message formatting and attachments during development; describe that evidence as local delivery.

## Submission

Submit one PDF with three accessible video links: Part 1 Task 1 (30-45 seconds), Part 1 Task 2 (30-45 seconds), and Part 2 Task 2 email notifications (about one minute). The email video must show the pipeline, its completed execution, and both received stage notifications with log attachments. Each recording needs sound and the student's spoken full name and student ID at its beginning. The tutor must have permission to view each recording. Source code and archived Jenkins evidence support the demos; they do not replace the required videos.
