# Controle de Empréstimos

Sistema administrativo responsivo em HTML, CSS e JavaScript, com Firebase Authentication, Cloud Firestore e upload de imagens via ImgBB.

## Arquivos
- `index.html`: telas e formulários.
- `style.css`: identidade visual responsiva.
- `app.js`: autenticação, cadastro, cálculo e consultas.
- `config.example.js`: modelo de configuração. Copie para `config.js`.
- `firestore.rules`: regras iniciais do banco.

## 1. Criar o Firebase
1. Acesse https://console.firebase.google.com/ e crie um projeto.
2. Adicione um aplicativo Web e copie os dados de configuração.
3. Em Authentication > Sign-in method, habilite **E-mail/senha**.
4. Em Authentication > Users, crie manualmente o usuário administrador.
5. Em Firestore Database, crie o banco de dados.
6. Abra `config.example.js`, faça uma cópia chamada `config.js` e preencha `firebaseConfig`.
7. Preencha `ADMIN_EMAIL` com o e-mail exato do administrador.
8. Copie o conteúdo de `firestore.rules` para a aba Rules do Firestore e substitua `SEU_EMAIL_ADMINISTRADOR` pelo mesmo e-mail.

## 2. Configurar ImgBB
1. Acesse https://api.imgbb.com/ e gere uma API key.
2. Cole a chave em `IMGBB_API_KEY` no `config.js`.
3. O upload aceita imagens de até 8 MB.

**Alerta importante sobre documentos:** o ImgBB é um serviço externo de hospedagem de imagens e não deve ser tratado como armazenamento privado de documentos. Links de imagens podem ser acessados por terceiros que os obtenham. Para fotos de RG, use preferencialmente Firebase Storage com regras privadas e acesso autenticado, ou outro armazenamento com controle de acesso. A integração atual permite enviar ambas as imagens ao ImgBB apenas se você decidir assumir esse risco. Não cadastre documentos reais antes de definir uma solução segura e revisar a conformidade com a LGPD.

## 3. Executar localmente
Como o projeto usa módulos JavaScript, não abra o `index.html` diretamente pelo duplo clique.
- Abra a pasta no VS Code.
- Instale a extensão **Live Server**.
- Clique com o botão direito em `index.html` e escolha **Open with Live Server**.

Também é possível usar qualquer servidor estático local.

## 4. Cálculo
Juros totais simples, aplicados uma única vez sobre o principal:
- juros = valor emprestado × percentual / 100
- total previsto = valor emprestado + juros

Não há capitalização automática nem juros por dia/mês. O percentual é o total acordado para aquele empréstimo.

## 5. Observações
- O painel é de uso administrativo e não oferece portal público para clientes.
- O indicador "Total emprestado" considera empréstimos ainda não quitados.
- O total previsto a receber considera empréstimos em aberto.
- A exclusão de cliente é bloqueada enquanto houver empréstimos vinculados.
- A exclusão de empréstimos é definitiva.
- Para produção, revise as regras do Firebase, configure domínio autorizado em Authentication e considere habilitar App Check, backups e monitoramento.
- O sistema é um organizador de registros; não substitui contrato, comprovantes, análise jurídica ou contábil. Verifique a legislação aplicável à atividade de concessão de crédito e às taxas praticadas.
