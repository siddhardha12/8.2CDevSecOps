// Part 1 Task 2 and the selected Part 2 Task 2: Extended Email notifications.
// Configure Pipeline script from SCM, branch main, script path Jenkinsfile.
// Configure SMTP under Manage Jenkins > System > Extended E-mail Notification.

def notificationRecipient() {
    return params.NOTIFY_EMAIL?.trim() ?: env.ASSIGNMENT_NOTIFY_EMAIL?.trim()
}

def runNpmAction(String action) {
    def command = "node ci/run-npm.js ${action}"
    def status = isUnix()
        ? sh(script: command, returnStatus: true)
        : bat(script: "@${command}", returnStatus: true)

    // Keep the command outcome: currentBuild.currentResult is build-wide and
    // cannot describe an unsuccessful test that the task permits to continue.
    if (action == 'test') {
        env.TEST_HELPER_EXIT = "${status}"
    } else if (action == 'audit') {
        env.AUDIT_HELPER_EXIT = "${status}"
    }

    if (status != 0 && action in ['test', 'coverage']) {
        // The sheet uses npm test || true and npm run coverage || true.
        // Continue even when the command could not complete reliably, while
        // retaining its raw failure verdict and visibly marking this stage.
        def outcome = status == 10 ? 'NOT_A_PASS' : 'COMMAND_FAILURE'
        catchError(buildResult: 'SUCCESS', stageResult: 'UNSTABLE', catchInterruptions: false) {
            error("${outcome}: ${action} did not pass (helper exit ${status}). The task permits continuation; see the real outcome in archived logs/${action}-result.json.")
        }
    } else if (status != 0) {
        error("${action} failed because the command or scan could not complete reliably (helper exit ${status}). See archived logs.")
    }
}

def sendStageNotification(String action, String stageName) {
    def helperExit = action == 'test' ? env.TEST_HELPER_EXIT : env.AUDIT_HELPER_EXIT
    def stageStatus = helperExit == '0' ? 'SUCCESS' : (action == 'test' && helperExit ? 'UNSTABLE' : 'FAILURE')
    def outcome = helperExit == '0' ? 'SUCCESS' : (helperExit == '10' ? 'FAILURE (NOT_A_PASS)' : 'FAILURE (COMMAND_FAILURE)')
    if (!helperExit && currentBuild.currentResult == 'ABORTED') {
        stageStatus = 'ABORTED'
        outcome = 'ABORTED'
    }
    def resultFile = "logs/${action}-result.json"
    def commandResult = fileExists(resultFile)
        ? readFile(file: resultFile, encoding: 'UTF-8')
        : 'No completed helper result exists; inspect the attached console log for the actual error or interruption.'
    def interpretation = action == 'test'
        ? 'The upstream npm test invokes snyk test. A continued build does not turn an unsuccessful test into a pass.'
        : 'SUCCESS means the audit commands completed and produced a validated report. SECURITY_FINDINGS in the result means vulnerable dependencies were found; it does not mean the application is secure.'
    def message = """Task 6.1C - Extended Email notification
Job: ${env.JOB_NAME}
Build: #${env.BUILD_NUMBER}
Stage: ${stageName}
Jenkins stage status before notification: ${stageStatus}
Command outcome: ${outcome}
Helper exit code: ${helperExit ?: 'NOT_COMPLETED'}
Commit: ${env.GIT_COMMIT ?: 'See the attached checkout console output'}
Build URL: ${env.BUILD_URL}

${interpretation}

Actual command result:
${commandResult}

Attachments contain the real stage command logs and the console output captured at this notification. Later stages may still be running.
"""
    writeFile file: "logs/${action}-notification.txt", text: message, encoding: 'UTF-8'
    def attachments = action == 'test'
        ? 'logs/npm-test*,logs/test-result.json,logs/test-notification.txt'
        : 'logs/npm-audit*,logs/audit-result.json,logs/audit-summary.json,logs/audit-notification.txt'

    // Email Extension can return normally after an SMTP error. Its post-send
    // hook adds a marker on this build only after SMTP DATA response 250.
    // This confirms SMTP acceptance; actual inbox receipt is checked separately.
    // A secured controller may require administrator approval for this hook.
    def receiptMarker = "[email-${action}:SMTP_ACCEPTED:#${env.BUILD_NUMBER}]"
    def postSend = """
if (transport.getLastReturnCode() == 250) {
    run.setDescription((run.getDescription() ?: '') + ' ${receiptMarker}')
    logger.println('Email ${action}: SMTP accepted the message (250); inbox delivery requires mailbox verification.')
} else {
    logger.println('Email ${action}: SMTP did not confirm acceptance; the pipeline will fail this notification.')
}
"""
    emailext(
        to: notificationRecipient(),
        subject: "[6.1C] ${env.JOB_NAME} #${env.BUILD_NUMBER} - ${stageName} - ${outcome}",
        body: message,
        mimeType: 'text/plain',
        attachmentsPattern: attachments,
        attachLog: true,
        compressLog: false,
        postsendScript: postSend
    )
    if (!(currentBuild.description ?: '').contains(receiptMarker)) {
        writeFile file: "logs/${action}-email-status.txt",
            text: 'SMTP_ACCEPTANCE_NOT_CONFIRMED\nCheck Extended E-mail Notification SMTP settings and the Jenkins console.\n',
            encoding: 'UTF-8'
        error("Email notification failed for ${stageName}: SMTP acceptance was not confirmed. Check the SMTP configuration and post-send script approval.")
    }
    writeFile file: "logs/${action}-email-status.txt",
        text: 'SMTP_ACCEPTED (250)\nThis confirms SMTP acceptance; verify receipt and attachments in the intended mailbox.\n',
        encoding: 'UTF-8'
}

pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timeout(time: 20, unit: 'MINUTES')
    }

    triggers {
        pollSCM('* * * * *')
    }

    parameters {
        string(name: 'NOTIFY_EMAIL', defaultValue: (env.ASSIGNMENT_NOTIFY_EMAIL ?: ''), description: 'One recipient address. Set this parameter or the Jenkins global environment variable ASSIGNMENT_NOTIFY_EMAIL; never commit SMTP credentials.')
    }

    stages {
        stage('Checkout') {
            steps {
                echo 'Tool: Git / Jenkins Git plugin. Check out the exact GitHub main revision for this build.'
                script {
                    def recipient = notificationRecipient()
                    if (!recipient || !(recipient ==~ /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/)) {
                        error('Set NOTIFY_EMAIL or the Jenkins global environment variable ASSIGNMENT_NOTIFY_EMAIL to one valid recipient address before running the assignment.')
                    }
                    env.TEST_HELPER_EXIT = ''
                    env.AUDIT_HELPER_EXIT = ''
                }
                // Keep installed dependencies for repeat commit-triggered runs.
                // Clear old evidence so every attachment belongs to this build.
                dir('logs') { deleteDir() }
                script {
                    def revision = checkout scm
                    env.GIT_COMMIT = revision.GIT_COMMIT ?: ''
                }
            }
        }

        stage('Install Dependencies') {
            steps {
                echo 'Tool: npm install. Install the project dependencies; npm audit runs separately below.'
                script { runNpmAction('install') }
            }
        }

        stage('Run Tests') {
            steps {
                echo 'Tool: npm test / Snyk CLI. Upstream maps npm test to snyk test; this is a security test, not a unit-test suite.'
                script { runNpmAction('test') }
            }
            post {
                always {
                    echo 'Notification tool: Jenkins Email Extension plugin. Email the actual test outcome and attached logs.'
                    script { sendStageNotification('test', 'Run Tests') }
                }
            }
        }

        stage('Generate Coverage Report') {
            steps {
                echo 'Tool: npm run coverage (Istanbul/nyc can provide coverage when configured). The upstream project has no coverage script; retain its actual failure without claiming a report.'
                script { runNpmAction('coverage') }
            }
        }

        stage('NPM Audit (Security Scan)') {
            steps {
                echo 'Tool: npm audit / npm advisory database. Preserve the known dependency vulnerabilities in this intentionally vulnerable demonstration project.'
                script { runNpmAction('audit') }
            }
            post {
                always {
                    echo 'Notification tool: Jenkins Email Extension plugin. Email the scan status and attach the real readable and JSON audit reports.'
                    script { sendStageNotification('audit', 'NPM Audit (Security Scan)') }
                }
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'logs/**/*,Jenkinsfile,ci/run-npm.js', allowEmptyArchive: true, onlyIfSuccessful: false
        }
    }
}
