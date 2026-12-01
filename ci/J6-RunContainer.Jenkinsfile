// J6-RunContainer — pulls the image from Docker Hub and runs it as container "mms" (host :8787 -> nginx :80).

pipeline {
    agent { node { label 'built-in'; customWorkspace '/var/lib/jenkins/workspace/mms-shared' } }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    parameters {
        string(name: 'IMAGE_TAG', defaultValue: '', description: 'Passed from J5-Ansible')
        string(name: 'APP_SERVER_IP', defaultValue: '', description: 'Passed from J5-Ansible')
    }

    environment {
        IMAGE = "abrar001/ensf:${params.IMAGE_TAG}"
    }

    stages {
        stage('Run Container') {
            steps {
                script {
                    if (!params.IMAGE_TAG || !params.APP_SERVER_IP) { error 'Missing parameters: start the chain from J1-Build.' }
                }
                sh 'printf "[app]\\n%s\\n" "$APP_SERVER_IP" > infra/ansible/inventory.ini'
                sshagent(credentials: ['f3da5a98-cc99-4014-bce8-ac047eb574cc']) {
                    dir('infra/ansible') {
                        sh 'ansible-playbook -i inventory.ini site.yml --tags container -e "image=$IMAGE"'
                    }
                }
                echo "Docker container: http://${params.APP_SERVER_IP}:8787"
            }
        }
    }

    post {
        success {
            build job: 'J7-Kubernetes', wait: false,
                parameters: [
                    string(name: 'IMAGE_TAG', value: params.IMAGE_TAG),
                    string(name: 'APP_SERVER_IP', value: params.APP_SERVER_IP)
                ]
        }
    }
}
