# Model Grove Keeper

# DESENVOLVIMENTO — SPAM MODELOS

Desenvolva uma aplicação web privada chamada **SPAM MODELOS**, destinada ao gerenciamento e à organização de contas autorizadas, separadas por grupos de modelos.

O sistema precisa ser simples, rápido, funcional e seguro. Não quero um sistema complexo. Quero transformar a planilha apresentada na imagem de referência em uma aplicação web real, com edição de dados e armazenamento permanente.

## 1. Tecnologias

Utilize uma arquitetura compatível com o Lovable:

- React.
- TypeScript.
- Tailwind CSS.
- Supabase.
- PostgreSQL.
- Supabase Auth.
- Supabase Edge Functions, quando necessário.

Utilize os recursos nativos do Lovable sempre que possível para simplificar o desenvolvimento e a manutenção.

## 2. Identidade visual

Utilize a imagem anexada como principal referência visual.

Características obrigatórias:

- Interface totalmente em português.
- Tema escuro.
- Fundo principal na cor #252525.
- Bordas finas na cor #777777.
- Textos brancos.
- Tabelas retangulares.
- Células com bordas horizontais e verticais bem definidas.
- Cantos retos nas tabelas.
- Fonte monoespaçada nas células.
- Títulos dos modelos destacados.
- Interface limpa e minimalista.
- Aproveitamento máximo da largura da tela.

Não utilize gráficos, dashboards complexos, efeitos exagerados, degradês ou elementos decorativos desnecessários.

A interface deve parecer uma planilha digital organizada, seguindo fielmente a imagem enviada.

## 3. Tela de login

Antes de acessar o sistema, o usuário deverá passar por uma tela de autenticação.

A tela deverá possuir:

- Título SPAM MODELOS.
- Campo de e-mail.
- Campo de senha.
- Botão Entrar.
- Opção de recuperação de senha.
- Autenticação em dois fatores.
- Mensagens de erro claras.

Não disponibilize cadastro público. Somente usuários previamente autorizados poderão acessar o sistema.

Implemente autenticação real utilizando Supabase Auth.

Nenhuma informação cadastrada deverá ser acessível sem autenticação e autorização.

## 4. Página principal

Após o login, o usuário deverá ser direcionado diretamente à página principal de gerenciamento.

No cabeçalho, disponibilize:

- Nome SPAM MODELOS.
- Campo de pesquisa.
- Botão Novo modelo.
- Botão Exportar.
- Botão Sair.

Abaixo do cabeçalho, exiba todos os modelos organizados verticalmente, um abaixo do outro, permitindo a rolagem da página.

Não crie páginas diferentes para cada modelo. Quero visualizar todos os grupos na mesma tela.

## 5. Estrutura inicial

Ao iniciar o sistema pela primeira vez, crie automaticamente os seguintes grupos:

- MODELO 01
- MODELO 02
- MODELO 03
- MODELO 04
- MODELO 05
- MODELO 06
- MODELO 07
- MODELO 08
- MODELO 09
- MODELO 10
- MODELO 11
- MODELO 12
- MODELO 13
- MODELO 14

Cada modelo deverá possuir inicialmente 10 linhas, totalizando 140 espaços disponíveis.

Todos os campos deverão começar vazios, sem dados fictícios.

## 6. Estrutura das tabelas

Cada modelo deverá possuir uma tabela com quatro colunas:

| Nome | Usuário | E-mail | Senha |
|---|---|---|---|
| 01 - | | | |
| 02 - | | | |
| 03 - | | | |
| 04 - | | | |
| 05 - | | | |
| 06 - | | | |
| 07 - | | | |
| 08 - | | | |
| 09 - | | | |
| 10 - | | | |

As quatro colunas devem possuir larguras semelhantes, como na imagem de referência.

A numeração deverá ficar fixa dentro da primeira coluna, sem impedir a edição do nome.

Cada célula deverá ser editável diretamente, sem necessidade de abrir formulários ou janelas adicionais.

O usuário deverá conseguir navegar entre as células utilizando Tab, Enter e as teclas direcionais.

A coluna Senha deverá apresentar uma máscara de proteção e um botão discreto para acessar a credencial correspondente em um gerenciador de senhas seguro.

## 7. Gerenciamento de modelos

Permita que o usuário:

- Crie novos modelos.
- Renomeie modelos existentes.
- Adicione novas linhas.
- Exclua linhas.
- Exclua modelos.
- Recolha e expanda as tabelas.
- Reorganize a ordem dos modelos.
- Duplique estruturas vazias.

Ao criar um novo modelo, gere automaticamente uma tabela com 10 linhas vazias.

Não estabeleça um limite fixo de modelos ou linhas no código.

Solicite confirmação antes de excluir informações.

## 8. Salvamento automático

Esta funcionalidade é obrigatória.

Sempre que o usuário editar uma célula, salve automaticamente a informação no banco de dados.

Implemente um pequeno intervalo de debounce para evitar requisições desnecessárias.

Exiba indicadores discretos:

- Salvando...
- Salvo.
- Erro ao salvar.

Somente informe que os dados foram salvos após a confirmação do banco de dados.

Caso ocorra uma falha de conexão, preserve temporariamente as alterações não sensíveis em memória e permita tentar novamente.

Os dados deverão permanecer disponíveis após atualizar a página, fechar o navegador ou acessar o sistema em outro computador autorizado.

Não utilize localStorage como banco de dados principal.

## 9. Copiar e colar

Implemente uma experiência semelhante à de uma planilha.

Permita:

- Copiar células individuais.
- Copiar linhas completas.
- Colar informações diretamente nas células.
- Colar múltiplas linhas separadas por tabulações.
- Importar informações de planilhas.
- Copiar a estrutura de um modelo.
- Copiar todos os modelos.

Não inclua senhas em operações de cópia em massa, importações comuns ou exportações.

## 10. Sistema de pesquisa

Adicione um campo de pesquisa global que permita encontrar registros por:

- Nome.
- Nome de usuário.
- E-mail.
- Nome do modelo.

A pesquisa deverá funcionar instantaneamente e indicar em qual modelo o registro está cadastrado.

## 11. Banco de dados

Crie uma estrutura relacional organizada no Supabase.

Tabela models:

- id
- owner_id
- name
- position
- created_at
- updated_at

Tabela accounts:

- id
- owner_id
- model_id
- position
- name
- username
- email
- credential_reference
- created_at
- updated_at

Tabela audit_logs:

- id
- user_id
- action
- entity_type
- entity_id
- created_at

Utilize UUIDs, chaves estrangeiras, índices, restrições de integridade e migrations versionadas.

Garanta que os 14 modelos iniciais sejam criados somente uma vez para cada proprietário autorizado, evitando registros duplicados.

## 12. Segurança e proteção de dados

A segurança é uma prioridade absoluta deste projeto.

O sistema armazenará informações privadas. Não poderá existir nenhuma exposição pública desses registros.

Implemente obrigatoriamente:

- Row Level Security em todas as tabelas privadas.
- Políticas de acesso baseadas no usuário autenticado.
- Isolamento dos dados entre usuários.
- Validação de autorização no backend.
- Proteção de todas as rotas privadas.
- Autenticação em dois fatores.
- Bloqueio de tentativas excessivas de login.
- Expiração de sessões inativas.
- Comunicação exclusivamente por HTTPS em produção.
- Registro de alterações importantes.
- Proteção contra SQL Injection e XSS.
- Validação de todos os dados recebidos.
- Backups protegidos.
- Bloqueio de indexação por mecanismos de pesquisa.

Não armazene senhas de contas externas em texto puro no PostgreSQL.

Para credenciais externas, utilize um gerenciador de senhas dedicado e auditado, mantendo no sistema apenas a referência ao registro correspondente.

Não implemente criptografia improvisada nem mecanismos próprios de armazenamento de senhas sem revisão especializada.

Nunca exponha chaves privadas, service_role keys ou segredos administrativos no frontend.

Utilize o gerenciamento de Secrets do backend.

Não registre credenciais, tokens ou informações secretas nos logs.

Não considere uma rota segura apenas por estar escondida na interface.

## 13. Exportação

Permita exportar os registros nos seguintes formatos:

- CSV.
- Excel (.xlsx).
- Texto separado por tabulações.

O usuário deverá conseguir exportar um modelo individual ou todos os modelos.

As exportações deverão manter a organização e a numeração das linhas.

Nunca inclua senhas, tokens ou segredos nas exportações.

## 14. Responsividade

O sistema deverá funcionar em:

- Computadores.
- Notebooks.
- Tablets.
- Celulares.

Priorize a experiência desktop.

Em telas menores, utilize rolagem horizontal nas tabelas sem destruir a estrutura das células.

## 15. Testes obrigatórios

Antes de considerar o projeto concluído, valide:

- Login e logout.
- Autenticação em dois fatores.
- Bloqueio de acesso sem autenticação.
- Isolamento de registros entre usuários diferentes.
- Criação dos 14 modelos iniciais.
- Criação das 140 linhas iniciais.
- Edição de células.
- Salvamento automático.
- Persistência após atualizar a página.
- Criação e exclusão de modelos.
- Criação e exclusão de linhas.
- Pesquisa global.
- Copiar e colar.
- Importação.
- Exportação.
- Responsividade.
- Tratamento de falhas de conexão.
- Proteção das APIs.
- Ausência de segredos expostos no frontend.

Execute também a análise de segurança disponibilizada pelo Lovable e revise as políticas RLS do Supabase.

Utilize dados fictícios durante os testes.

## 16. Instrução final

Não desenvolva apenas uma demonstração visual ou um protótipo.

Entregue uma aplicação funcional, integrada ao banco de dados, com autenticação real e persistência de informações.

Todos os botões deverão funcionar.

Não utilize dados simulados para substituir funcionalidades reais.

Mantenha a interface extremamente simples, seguindo fielmente a imagem de referência.

A complexidade deverá ficar no backend, não na experiência do usuário.

O resultado final deverá ser uma planilha web privada, organizada, editável, expansível e protegida.

Caso alguma funcionalidade dependa de configuração externa ou manual, informe exatamente o que precisa ser configurado. Não declare que a aplicação está segura ou pronta para produção sem realizar as validações necessárias.

Implemente agora o projeto completo SPAM MODELOS.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://model-grove-keeper.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/075ad501-6da1-493d-89df-7d8b4543ad1b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
