# Estoque — Sistema de Gestão de Estoque e Vendas

**Demo online:** https://servidor.tailbd504e.ts.net (hospedada em um servidor caseiro; pode ficar temporariamente fora do ar)

Sistema de controle de estoque com autenticação, controle de acesso por papel (admin/usuário) e registro de vendas com atualização automática de estoque, construído com **Spring Boot** e **Spring Security** no backend, banco de dados relacional para persistência, e um frontend em **JavaScript puro** consumindo a própria API REST.

Este projeto nasceu como um estudo prático de desenvolvimento backend e evoluiu para um sistema completo: cadastro e gestão de produtos, registro de vendas com validação de estoque, geração de relatórios, e um painel administrativo com controle de usuários e permissões.

---

## Telas

![Dashboard com análise de vendas](docs/img/dashboard.png)

| Caixa | Recibo |
|---|---|
| ![Tela de caixa](docs/img/caixa.png) | ![Comprovante de venda](docs/img/recibo.png) |

| Produtos | Ranking de vendedores |
|---|---|
| ![Controle de estoque](docs/img/produtos.png) | ![Ranking de vendedores](docs/img/ranking.png) |

| Relatórios | Usuários |
|---|---|
| ![Relatórios](docs/img/relatorios.png) | ![Gestão de usuários](docs/img/usuarios.png) |

| Login |
|---|
| ![Tela de login](docs/img/login.png) |

---

## Infraestrutura

A demo roda em um **notebook antigo reaproveitado como servidor caseiro** (Intel Core i3 de 2010, 2 GB de RAM), sem serviço de hospedagem pago.

```mermaid
flowchart LR
    A[Navegador] -- HTTPS --> B[Tailscale Funnel]
    B --> C[Spring Boot :8080]
    C --> D[(MariaDB)]
    subgraph Servidor caseiro - Debian 13
    C
    D
    end
```

- **Sistema:** Debian 13, sem interface gráfica
- **Execução:** serviço do `systemd` com usuário próprio para a aplicação e reinício automático em caso de falha
- **Memória:** heap do Java limitado a 384 MB, por causa do hardware
- **Segredos:** senhas e chave de cadastro ficam em um arquivo de ambiente no servidor, fora do repositório
- **Acesso externo:** HTTPS pelo Tailscale Funnel, sem abrir portas no roteador
- **Atualização:** o `.jar` é gerado na máquina de desenvolvimento e copiado por `scp`, com backup do banco antes da troca

---

## Funcionalidades

- **Autenticação e autorização** — login por sessão via Spring Security, senhas criptografadas com BCrypt, controle de acesso por papel (`ADMIN` / `USER`)
- **CRUD de produtos** — cadastro, edição, listagem e exclusão
- **Exclusão segura de produtos (soft delete)** — produtos sem vendas são excluídos permanentemente; produtos com histórico de vendas são desativados em vez de removidos, preservando a integridade dos relatórios. Existe uma visualização dedicada para consultar e reativar produtos desativados
- **Controle de estoque** — registro de vendas com baixa automática de estoque (operação transacional), e entrada manual de itens
- **Relatórios de vendas** — faturamento do dia e total, produto mais vendido e forma de pagamento mais usada, calculados em tempo real com Java Streams; o indicador de estoque baixo considera apenas produtos ativos
- **Gestão de usuários** — painel administrativo para promover/rebaixar permissões, gerar senha temporária e visualizar solicitações de reset
- **Caixa** — venda com carrinho, cálculo de troco e recibo
- **Ranking e gráficos** — ranking de vendedores com filtro por período; o vendedor vê apenas os próprios números e o topo da lista
- **Cadastro com chave de acesso** — novas contas exigem uma chave definida no servidor
- **Perfil de usuário** — foto de perfil persistida no banco de dados (por usuário, não local ao navegador), troca de senha
- **Dados de exemplo automáticos** — na primeira inicialização, o usuário `admin` e alguns produtos de exemplo são criados automaticamente

---

## Stack técnica

| Camada         | Tecnologia                                              |
|----------------|-----------------------------------------------------------|
| Backend        | Java 21, Spring Boot, Spring Security, Spring Data JPA    |
| Banco de dados | MySQL (desenvolvimento), MariaDB (servidor)                |
| Frontend       | HTML, CSS, JavaScript puro (Fetch API), Bootstrap 5        |
| Build          | Maven                                                      |

---

## Arquitetura

O backend segue uma arquitetura em camadas clássica:

```
Controller → Service → Repository → Model
```

- **Controller** — recebe requisições HTTP e devolve respostas, sem regra de negócio complexa
- **Service** — concentra a lógica de negócio (ex: orquestração transacional do fluxo de venda, soft delete de produtos)
- **Repository** — interfaces do Spring Data JPA, sem necessidade de implementação manual
- **Model** — entidades JPA mapeadas para as tabelas do banco

Pontos de destaque:

- Senha nunca é exposta em respostas da API (`@JsonProperty(access = WRITE_ONLY)` na entidade `Usuario`)
- Autenticação usa um `UserDetailsService` customizado, ligando o Spring Security à tabela de usuários do banco
- O fluxo de venda (baixa de estoque + registro do histórico) é protegido com `@Transactional`, garantindo que as duas operações aconteçam de forma atômica
- Exclusão de produtos com vendas associadas é tratada como soft delete (campo `ativo`), evitando violação de integridade referencial e perda de histórico financeiro
- Relatórios são calculados em memória com Stream API / Collectors, agregando dados de vendas sem SQL manual
- Foto de perfil é persistida no banco (campo `fotoUrl`), evitando inconsistência entre diferentes contas no mesmo navegador ou entre dispositivos diferentes

---

## Como rodar localmente

### Pré-requisitos

- Java 21
- Maven (ou usar o wrapper incluso, `./mvnw`)
- MySQL rodando localmente

### 1. Configurar o banco de dados

Crie um banco MySQL e ajuste a URL/usuário em `src/main/resources/application.properties`, se necessário, ou defina as variáveis de ambiente:

```bash
export SPRING_DATASOURCE_URL=jdbc:mysql://localhost:3306/seu_banco?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC
export SPRING_DATASOURCE_USERNAME=root
export SPRING_DATASOURCE_PASSWORD=sua_senha
```

> ⚠️ A senha do banco **não possui valor padrão** no projeto — é obrigatório definir a variável `SPRING_DATASOURCE_PASSWORD` antes de rodar a aplicação, por questão de segurança (evita credenciais expostas no código-fonte).

### 2. Rodar a aplicação

```bash
./mvnw clean
./mvnw spring-boot:run
```

A aplicação sobe em `http://localhost:8080`.

### 3. Primeiro acesso

Antes de iniciar, defina a senha do administrador e a chave de cadastro:

```bash
export ADMIN_SENHA=escolha_uma_senha_forte
export CHAVE_CADASTRO=escolha_uma_chave
```

Com o banco vazio, o sistema cria o usuário `admin` e alguns produtos de exemplo. Sem `ADMIN_SENHA`, uma senha aleatória é gerada e aparece uma única vez no terminal. Sem `CHAVE_CADASTRO`, ninguém consegue criar novas contas.

---

## Principais endpoints

| Método | Rota                          | Acesso        | Descrição                                       |
|--------|-------------------------------|---------------|----------------------------------------------------|
| POST   | `/usuario`                     | Público       | Cadastro de novo usuário (exige a chave)            |
| GET    | `/usuario/me`                  | Autenticado   | Dados do usuário logado                             |
| POST   | `/usuario/foto`                | Autenticado   | Atualiza a foto de perfil                           |
| POST   | `/usuario/alterar-senha`       | Autenticado   | Troca a própria senha                               |
| GET    | `/usuario`                     | Admin         | Lista todos os usuários                             |
| PUT    | `/usuario/{id}`                | Admin         | Edita um usuário (incluindo papel/role)             |
| POST   | `/usuario/{id}/gerar-senha`    | Admin         | Gera senha temporária para outro usuário            |
| GET    | `/produto`                     | Autenticado   | Lista produtos ativos                               |
| GET    | `/produto/desativados`         | Autenticado   | Lista produtos desativados                          |
| POST   | `/produto`                     | Autenticado   | Cadastra produto                                    |
| PUT    | `/produto/{id}`                | Autenticado   | Edita um produto                                    |
| DELETE | `/produto/{id}`                | Autenticado   | Exclui um produto (ou desativa, se houver vendas)   |
| POST   | `/produto/{id}/reativar`       | Autenticado   | Reativa um produto previamente desativado           |
| POST   | `/produto/{id}/vender`         | Autenticado   | Registra venda e baixa estoque                      |
| POST   | `/produto/{id}/entrada`        | Autenticado   | Registra entrada de estoque                         |
| POST   | `/caixa/finalizar`             | Autenticado   | Finaliza a venda do carrinho                        |
| GET    | `/venda/ranking`               | Autenticado   | Ranking de vendedores                               |
| GET    | `/venda/relatorio`             | Autenticado   | Relatório agregado de vendas                        |

---

## Exclusão de produtos

Produtos sem vendas registradas são excluídos permanentemente. Produtos que já possuem histórico de vendas são desativados em vez de excluídos, preservando a integridade dos relatórios e do histórico financeiro do sistema. Produtos desativados podem ser consultados e reativados a qualquer momento na tela de Produtos.

---

## Decisões técnicas e possíveis melhorias

Documentar isso é parte de manter um projeto honesto sobre suas limitações atuais:

- **CSRF desabilitado** — o frontend consome a API via chamadas JSON/Fetch, não via formulários tradicionais com cookie de sessão; uma evolução natural seria migrar para autenticação via JWT, eliminando esse problema de raiz
- **Foto de perfil em base64 no banco** — funciona bem na escala atual, mas armazenamento de arquivos dedicado (ex: S3) seria mais adequado para produção
- **Verificação de papel administrativo** — hoje é feita manualmente dentro dos métodos do `UsuarioController`; o Spring Security oferece anotações como `@PreAuthorize` que poderiam simplificar essa lógica

---

## Estrutura do projeto

```
src/main/java/com/kaique/crudapi/
├── Controller/       # Endpoints REST
├── Interface/        # Repositórios (Spring Data JPA)
├── Model/            # Entidades JPA
├── Service/          # Regras de negócio
├── SecurityConfig    # Configuração do Spring Security
└── CrudApiApplication

src/main/resources/
├── static/           # Frontend (HTML, CSS, JS por página)
└── application.properties
```

---

## Autor

Desenvolvido por **Kaique Emanuel**, estudante de Engenharia de Software.

## Licença

Copyright © 2026 Kaique Emanuel Silva. Todos os direitos reservados. Veja o arquivo `LICENSE`.
