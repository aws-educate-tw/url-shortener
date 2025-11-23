# short-url


```bash
cd src/url_service/terraform
terraform init -backend-config="env/local-dev/env.tfbackend" -reconfigure
terraform plan -var-file="env/local-dev/env.tfvars"
terraform apply -var-file="env/local-dev/env.tfvars"
```
