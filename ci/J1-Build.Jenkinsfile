// J1-Build — first job of the 7-job chain (J1 → J7), started by the GitHub webhook on pushes to main.
// All jobs share one workspace, so later jobs reuse this checkout and build/ output.
// The image tag for the whole chain is this job's build number.

pipeline {
    agent { node { label 'built-in'; customWorkspace '/var/lib/jenkins/workspace/mms-shared' } }

    triggers {
        githubPush()
    }

    options {
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    stages {
        stage('Build') {
            steps {
                sh '''
                    bun install
                    bun run build
                '''
            }
        }
    }

    post {
        success {
            build job: 'J2-Selenium', wait: false,
                parameters: [string(name: 'IMAGE_TAG', value: env.BUILD_NUMBER)]
        }
    }
}
