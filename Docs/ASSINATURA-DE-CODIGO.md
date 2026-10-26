# Assinatura de Código e Bloqueio do Windows

## Diagnóstico Confirmado

O Controle Inteligente de Aplicativos (Smart App Control) bloqueou o novo executável de testes Rust com erro 4551. Eventos 3077 de Code Integrity apontaram para a política `VerifiedAndReputableDesktop`, ID `{0283ac0f-fff1-49ae-ada1-8a933130cad6}`. O serviço release executa; esse fato não comprova que a suíte de testes pode ser executada.

Nenhuma política de segurança foi alterada. A suíte Rust atual de 22 testes foi compilada, mas sua execução permanece bloqueada. Cálculos foram conferidos pela API com implementação independente, e os testes de interface passaram; ver [Testes](TESTES.md).

## Manter a Proteção Ativa

É necessário assinar os executáveis com certificado específico de **Code Signing**, emitido por provedor confiável para o Smart App Control. Um certificado autoassinado criado no computador não atende a esse requisito de confiança pública. Não presumir que certificados de outros usos, como autenticação pessoal ou fiscal, permitem assinatura de código.

Fluxo:

1. Obter certificado de assinatura de código e concluir a validação de identidade do fornecedor.
2. Configurar o certificado e a chave no token, armazenamento ou serviço de assinatura indicado pelo fornecedor.
3. Compilar os executáveis.
4. Assinar os artefatos e verificar a assinatura antes de executá-los.

O SignTool foi localizado neste computador em `C:\Program Files (x86)\Windows Kits\10\bin\10.0.26100.0\x64\signtool.exe`. Não foi encontrado certificado de Code Signing válido com chave privada disponível no armazenamento pessoal do usuário durante a consulta de 26/10/2026. Isso não verifica tokens desconectados nem contas externas de assinatura.

Exemplo ilustrativo para certificado já configurado no armazenamento pessoal:

```powershell
signtool sign /sha1 "IMPRESSAO_DIGITAL_DO_CERTIFICADO" `
  /fd SHA256 /tr "URL_TIMESTAMP_DO_FORNECEDOR" `
  /td SHA256 "arquivo.exe"

signtool verify /pa /v "arquivo.exe"
```

Thumbprint e URL precisam corresponder ao fornecedor e à configuração real. A chave privada e suas credenciais não devem ser incluídas no Git. Arquivos PFX/P12/KEY/PEM estão ignorados pelo projeto.

## Particularidades dos Testes Rust

Assinar somente `lotofacil-server.exe` não resolve o bloqueio dos executáveis de teste. Cada nova compilação que altere um artefato exige nova assinatura. Dependências também podem executar programas de compilação antes da geração do aplicativo.

A integração automática entre compilação, assinatura e testes ainda **não foi implementada**, pois depende de certificado ou serviço de assinatura configurado. Não inserir senhas de certificados nos scripts ou na linha de comando versionada.

## Configuração do Windows

O Smart App Control não oferece exceção individual por aplicativo. Desativá-lo nas configurações afeta essa camada para todos os aplicativos; a proteção antivírus é separada. Atualizações recentes permitem reativação sem reinstalação, mas o aviso e a disponibilidade apresentados no próprio dispositivo devem ser conferidos. Nenhuma desativação foi realizada pelo agente.

## Referências Oficiais

- [Assinar aplicativo para compatibilidade com Smart App Control](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/code-signing-for-smart-app-control)
- [SignTool](https://learn.microsoft.com/en-us/dotnet/framework/tools/signtool-exe)
- [Perguntas Frequentes do Smart App Control](https://support.microsoft.com/pt-br/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions)
