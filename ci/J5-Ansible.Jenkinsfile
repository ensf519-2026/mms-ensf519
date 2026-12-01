// J5-Ansible — connects to the app server over SSH and installs Docker (site.yml --tags docker).

pipeline {
    agent { node { label 'built-in'; customWorkspace '/var/lib/jenkins/workspace/mms-shared' } }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    parameters {
        string(name: 'IMAGE_TAG', defaultValue: '', description: 'Passed from J4-Terraform')
        string(name: 'APP_SERVER_IP', defaultValue: '', description: 'Passed from J4-Terraform')
    }

    stages {
        stage('Ansible') {
            steps {
                script {
                    if (!params.IMAGE_TAG || !params.APP_SERVER_IP) { error 'Missing parameters: start the chain from J1-Build.' }
                }
                sh '''
                    printf '[app]\\n%s\\n' "$APP_SERVER_IP" > infra/ansible/inventory.ini
                    for i in $(seq 1 30); do
                        nc -z -w 5 "$APP_SERVER_IP" 22 && break
                        sleep 5
                    done
                '''
                // Jenkins credential: SSH key for user ubuntu (AWS key pair "ENSF 519")
                sshagent(credentials: ['f3da5a98-cc99-4014-bce8-ac047eb574cc']) {
                    dir('infra/ansible') {
                        sh 'ansible-playbook -i inventory.ini site.yml --tags docker'
                    }
                }
            }
        }
    }

    post {
        success {
            build job: 'J6-RunContainer', wait: false,
                parameters: [
                    string(name: 'IMAGE_TAG', value: params.IMAGE_TAG),
                    string(name: 'APP_SERVER_IP', value: params.APP_SERVER_IP)
                ]
        }
    }
}
