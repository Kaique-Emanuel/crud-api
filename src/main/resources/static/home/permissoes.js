fetch('/usuario/me')
    .then(res => res.json())
    .then(usuario => {
        if (usuario.role === 'ADMIN') {
            document.body.classList.add('admin');
            return;
        }
        setText('titulo-analise', 'Análise das minhas vendas');
        setText('titulo-relatorio', 'Meu relatório');
        setText('sub-relatorio', 'Resumo das minhas vendas');
        setText('titulo-historico', 'Meu histórico de vendas');
    });