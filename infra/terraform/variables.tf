variable "region" {
  description = "AWS region for the app server"
  type        = string
  default     = "us-east-1"
}

variable "instance_type" {
  description = "EC2 instance type (k3s + 3 replicas + standalone container need ~4 GB RAM)"
  type        = string
  default     = "t3.medium"
}

variable "key_name" {
  description = "Name of an existing EC2 key pair; its private key is the Jenkins app-server-ssh credential"
  type        = string
}

variable "allowed_ssh_cidr" {
  description = "CIDR allowed to SSH to the app server (narrow this to the Jenkins server's IP/32)"
  type        = string
  default     = "0.0.0.0/0"
}
