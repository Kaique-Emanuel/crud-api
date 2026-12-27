// produtos.js - só o que rola na tela de produtos

let mostrandoDesativados = false;

// inicia a página de produtos
document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const acao = params.get('acao');
    if (acao === 'cadastrar') {
        new bootstrap.Modal(document.getElementById('modalCadastro')).show();
    } else if (acao === 'editar') {
        carregarListaEdicao();
        new bootstrap.Modal(document.getElementById('modalListaEdicao')).show();
    }

    if (document.getElementById('produto-tbody')) carregarProdutos();

    monitorarSistema();
    setInterval(monitorarSistema, 15000);

    const navbarEl = document.getElementById('navbar');
    if (!navbarEl) return;

    const observer = new MutationObserver(() => {
        if (!document.getElementById('menuLateral')) return;
        observer.disconnect();
        carregarDadosUsuario();
        atualizarInterfaceFotos();
        setActiveLink();
    });
    observer.observe(navbarEl, { childList: true, subtree: true });
});

// carrega produtos e preenche tabela
function carregarProdutos() {
    const url = mostrandoDesativados ? `${API_URL}/desativados` : API_URL;
    fetch(url)
        .then(res => res.json())
        .then(data => renderizarTabelaProdutos(data, mostrandoDesativados))
        .catch(err => console.error('Erro ao carregar produtos:', err));
}

// guarda a lista carregada para a busca filtrar sem chamar o servidor
let listaAtual = [];

function renderizarTabelaProdutos(data, desativados) {
    listaAtual = data;
    const estoque = p => p.quantidade || 0;
    setText('res-produtos', data.length);
    setText('res-baixo', data.filter(p => estoque(p) > 0 && estoque(p) < 5).length);
    setText('res-zerado', data.filter(p => estoque(p) <= 0).length);
    desenharTabela();
}

function desenharTabela() {
    const tbody = document.getElementById('produto-tbody');
    if (!tbody) return;

    const termo = (document.getElementById('busca-estoque')?.value || '').trim().toLowerCase();
    const id = termo.replace('#', '');
    const lista = listaAtual.filter(p =>
        String(p.id) === id || (p.nome || '').toLowerCase().includes(termo));

    // textContent não interpreta HTML, então um nome malicioso aparece só como texto
    const criar = (tag, classe, texto) => {
        const elemento = document.createElement(tag);
        if (classe) elemento.className = classe;
        if (texto !== undefined) elemento.textContent = texto;
        return elemento;
    };
    const botao = (icone, classe, titulo, acao) => {
        const b = criar('button', `acao ${classe}`);
        b.type = 'button';
        b.title = titulo;
        b.setAttribute('aria-label', titulo);
        b.append(criar('i', `bi ${icone}`));
        b.onclick = acao;
        return b;
    };

    tbody.replaceChildren(...lista.map(p => {
        const info = criar('div');
        info.append(criar('strong', '', p.nome), criar('small', '', `ID #${p.id}`));
        const produto = criar('div', 'item');
        produto.append(criar('span', 'letra', (p.nome || '?').charAt(0).toUpperCase()), info);

        const qtd = p.quantidade || 0;
        const nivel = qtd <= 0 ? 'zerado' : qtd < 5 ? 'baixo' : 'ok';
        const selo = criar('span', `selo ${nivel}`, qtd <= 0 ? 'Sem estoque' : `${qtd} un.`);

        const acoes = criar('div', 'acoes-linha');
        if (mostrandoDesativados) {
            acoes.append(botao('bi-arrow-clockwise', 'verde', 'Reativar', () => reativarProduto(p.id)));
        } else {
            acoes.append(
                botao('bi-cart-plus', 'verde', 'Vender', () => selecionarProdutoVendaPorId(p.id)),
                botao('bi-box-arrow-in-down', 'azul', 'Entrada de estoque', () => abrirEntradaEstoque(p.id)),
                botao('bi-pencil', 'amarelo', 'Editar', () => abrirFormEdicao(p.id)),
                botao('bi-trash', 'vermelho', 'Excluir', () => deletarProduto(p.id)));
        }

        const tr = criar('tr');
        [produto, formatarMoeda(p.valor), selo, String(p.vendas || 0), acoes].forEach(conteudo => {
            const td = criar('td');
            td.append(conteudo);
            tr.append(td);
        });
        return tr;
    }));

    if (!lista.length) {
        const td = criar('td', 'vazio', termo ? 'Nenhum produto encontrado.'
            : mostrandoDesativados ? 'Nenhum produto desativado.' : 'Nenhum produto cadastrado.');
        td.colSpan = 5;
        const tr = criar('tr');
        tr.append(td);
        tbody.append(tr);
    }
}

document.addEventListener('input', e => {
    if (e.target.id === 'busca-estoque') desenharTabela();
});

function alternarVisualizacaoDesativados() {
    mostrandoDesativados = !mostrandoDesativados;
    const btn = document.getElementById('btn-visualizacao-desativados');
    if (btn) {
        btn.innerHTML = mostrandoDesativados
            ? '<i class="bi bi-arrow-counterclockwise"></i> Ver produtos ativos'
            : '<i class="bi bi-archive"></i> Ver produtos desativados';
    }
    carregarProdutos();
}

function reativarProduto(id) {
    if (!confirm('Deseja reativar este produto?')) return;

    fetch(`${API_URL}/${id}/reativar`, { method: 'POST' })
        .then(async res => {
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.mensagem || 'Não foi possível reativar o produto.');
            }
            carregarProdutos();
        })
        .catch(err => alert(err.message || 'Erro ao reativar o produto.'));
}

// o botão de carrinho da tabela adiciona o produto no caixa
function selecionarProdutoVendaPorId(id) {
    window.adicionarAoCaixa(id);
}

// exclui produto do estoque
function deletarProduto(id) {
    if (!confirm('Deseja excluir este produto?')) return;

    fetch(`${API_URL}/${id}`, { method: 'DELETE' })
        .then(async res => {
            if (res.status === 204) {
                window.location.reload();
                return;
            }
            if (res.ok) {
                const data = await res.json().catch(() => ({}));
                alert(data.mensagem || 'Produto desativado.');
                window.location.reload();
                return;
            }
            alert('Não foi possível processar essa exclusão.');
        })
        .catch(() => alert('Erro de conexão ao tentar excluir o produto.'));
}

window.carregarListaEdicao = function () {
    fetch(API_URL)
        .then(res => res.json())
        .then(data => {
            const lista = document.getElementById('lista-para-editar');
            if (!lista) return;
            lista.innerHTML = '';
            data.forEach(p => {
                const li = document.createElement('li');
                li.className = 'list-group-item bg-dark text-white d-flex justify-content-between align-items-center border-secondary';
                li.innerHTML = `
                    <span></span>
                    <button class="btn btn-sm btn-outline-warning" onclick="abrirFormEdicao(${p.id})">Selecionar</button>`;
                li.querySelector('span').textContent = p.nome;
                lista.appendChild(li);
            });
        });
};

window.abrirFormEdicao = function (id) {
    const modalListaEl  = document.getElementById('modalListaEdicao');
    const instanceLista = bootstrap.Modal.getInstance(modalListaEl);
    if (instanceLista) instanceLista.hide();

    fetch(`${API_URL}/${id}`)
        .then(res => res.json())
        .then(p => {
            document.getElementById('edit-id').value         = p.id;
            document.getElementById('edit-nome').value       = p.nome;
            document.getElementById('edit-valor').value      = p.valor;
            document.getElementById('edit-quantidade').value = p.quantidade;
            new bootstrap.Modal(document.getElementById('modalEditar')).show();
        })
        .catch(err => alert('Erro ao buscar produto: ' + err));
};

function abrirEntradaEstoque(id) {
    fetch(`${API_URL}/${id}`)
        .then(res => res.json())
        .then(p => {
            document.getElementById('entrada-id').value = p.id;
            document.getElementById('entrada-nome').value = p.nome;
            document.getElementById('entrada-estoque-atual').value = p.quantidade || 0;
            document.getElementById('entrada-quantidade').value = 1;
            new bootstrap.Modal(document.getElementById('modalEntradaEstoque')).show();
        })
        .catch(err => alert('Erro ao buscar produto: ' + err));
}

document.addEventListener('submit', function (e) {
    const targetId = e.target.id;
    if (targetId === 'formEntradaEstoque') {
        e.preventDefault();
        registrarEntradaEstoque();
        return;
    }

    if (targetId !== 'formCadastro' && targetId !== 'formEditar') return;
    e.preventDefault();

    const isEdicao = targetId === 'formEditar';
    const id       = isEdicao ? document.getElementById('edit-id').value : '';
    const url      = isEdicao ? `${API_URL}/${id}` : API_URL;
    const metodo   = isEdicao ? 'PUT' : 'POST';

    const produto = {
        nome:       document.getElementById(isEdicao ? 'edit-nome'       : 'nome').value,
        valor:      parseFloat(document.getElementById(isEdicao ? 'edit-valor'      : 'valor').value),
        quantidade: parseInt(document.getElementById(isEdicao ? 'edit-quantidade'  : 'quantidade').value)
    };

    fetch(url, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(produto) })
        .then(res => {
            if (res.ok) { alert(isEdicao ? 'Atualizado!' : 'Cadastrado!'); window.location.reload(); }
            else alert('Erro ao processar requisição.');
        })
        .catch(err => console.error('Erro:', err));
});

function registrarEntradaEstoque() {
    const id = document.getElementById('entrada-id').value;
    const quantidade = parseInt(document.getElementById('entrada-quantidade').value, 10);

    if (!quantidade || quantidade <= 0) {
        alert('Informe uma quantidade válida para entrada.');
        return;
    }

    fetch(`${API_URL}/${id}/entrada`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantidade })
    })
        .then(async res => {
            const contentType = res.headers.get('content-type') || '';
            const data = contentType.includes('application/json') ? await res.json() : {};
            if (!res.ok) throw new Error(data.mensagem || 'Erro ao registrar entrada.');
            return data;
        })
        .then(() => {
            bootstrap.Modal.getInstance(document.getElementById('modalEntradaEstoque')).hide();
            carregarProdutos();
            alert('Entrada registrada!');
        })
        .catch(error => alert(error.message));
}
