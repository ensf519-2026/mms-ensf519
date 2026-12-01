// J4-Terraform — provisions (or reuses) the app server EC2 and passes its IP down the chain.
// State lives in $JENKINS_HOME/terraform-state so every run reuses the same server.

pipeline {
    agent { node { label 'built-in'; customWorkspace '/var/lib/jenkins/workspace/mms-shared' } }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    parameters {
        string(name: 'IMAGE_TAG', defaultValue: '', description: 'Passed from J3-DockerPush')
    }

    environment {
        AWS_REGION = 'us-east-1'
        AWS_KEY_NAME = 'ENSF 519'
        TF_STATE_DIR = "${env.JENKINS_HOME}/terraform-state/mms-ensf519"
    }

    stages {
        stage('Terraform') {
            steps {
                script {
                    if (!params.IMAGE_TAG) { error 'IMAGE_TAG is empty: start the chain from J1-Build.' }
                }
                dir('infra/terraform') {
                    // Jenkins credential: AWS access key ID (username) + secret (password)
                    withCredentials([usernamePassword(credentialsId: '26c57421-9a40-4dc4-b473-d1a9036f646d', usernameVariable: 'AWS_ACCESS_KEY_ID', passwordVariable: 'AWS_SECRET_ACCESS_KEY')]) {
                        sh '''
                            mkdir -p "$TF_STATE_DIR"
                            terraform init -input=false -backend-config="path=$TF_STATE_DIR/terraform.tfstate"
                            terraform apply -input=false -auto-approve \
                                -var "region=$AWS_REGION" \
                                -var "key_name=$AWS_KEY_NAME"
                        '''
                        script {
                            env.APP_SERVER_IP = sh(script: 'terraform output -raw app_server_ip', returnStdout: true).trim()
                        }
                    }
                }
                echo "App server IP: ${env.APP_SERVER_IP}"
            }
        }
    }

    post {
        success {
            build job: 'J5-Ansible', wait: false,
                parameters: [
                    string(name: 'IMAGE_TAG', value: params.IMAGE_TAG),
                    string(name: 'APP_SERVER_IP', value: env.APP_SERVER_IP)
                ]
        }
    }
}
