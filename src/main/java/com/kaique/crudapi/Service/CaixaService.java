package com.kaique.crudapi.Service;

import com.kaique.crudapi.Interface.ProdutoRepository;
import com.kaique.crudapi.Interface.VendaRepository;
import com.kaique.crudapi.Model.Produto;
import com.kaique.crudapi.Model.Venda;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
public class CaixaService {

    public record Item(Long produtoId, Integer quantidade) {}
    public record Pedido(List<Item> itens, String formaPagamento, Double valorRecebido) {}

    private static final Set<String> FORMAS =
            Set.of("Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito");

    private final ProdutoRepository produtoRepository;
    private final VendaRepository vendaRepository;

    public CaixaService(ProdutoRepository produtoRepository, VendaRepository vendaRepository) {
        this.produtoRepository = produtoRepository;
        this.vendaRepository = vendaRepository;
    }

    // @Transactional: se qualquer item falhar, nada é salvo
    @Transactional
    public Map<String, Object> finalizar(Pedido pedido, String vendedor) {
        if (pedido.itens() == null || pedido.itens().isEmpty()) {
            throw new IllegalArgumentException("O carrinho está vazio.");
        }
        if (pedido.formaPagamento() == null || !FORMAS.contains(pedido.formaPagamento())) {
            throw new IllegalArgumentException("Selecione a forma de pagamento.");
        }

        // junta itens repetidos; o TreeMap mantém a ordem por id
        Map<Long, Integer> carrinho = new TreeMap<>();
        for (Item item : pedido.itens()) {
            if (item == null || item.produtoId() == null || item.quantidade() == null
                    || item.quantidade() <= 0 || item.quantidade() > 100_000) {
                throw new IllegalArgumentException("Há um item inválido no carrinho.");
            }
            carrinho.merge(item.produtoId(), item.quantidade(), Integer::sum);
        }

        String codigo = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        LocalDateTime agora = LocalDateTime.now();
        List<Venda> vendas = new ArrayList<>();
        List<Map<String, Object>> linhas = new ArrayList<>();
        long totalCentavos = 0;

        for (Map.Entry<Long, Integer> entrada : carrinho.entrySet()) {
            int quantidade = entrada.getValue();
            // trava o produto para dois caixas não venderem a mesma unidade
            Produto produto = produtoRepository.buscarParaVender(entrada.getKey())
                    .filter(p -> !Boolean.FALSE.equals(p.getAtivo()))
                    .orElseThrow(() -> new IllegalArgumentException("Um produto do carrinho não está mais disponível."));

            int estoque = produto.getQuantidade() != null ? produto.getQuantidade() : 0;
            if (estoque < quantidade) {
                throw new IllegalArgumentException(
                        "Estoque insuficiente de " + produto.getNome() + " (restam " + estoque + ").");
            }

            // o preço vem sempre do banco, nunca do navegador
            long precoCentavos = Math.round((produto.getValor() != null ? produto.getValor() : 0.0) * 100);
            long subtotal = precoCentavos * quantidade;
            totalCentavos += subtotal;

            produto.setQuantidade(estoque - quantidade);
            produto.setVendas((produto.getVendas() != null ? produto.getVendas() : 0) + quantidade);
            produtoRepository.save(produto);

            Venda venda = new Venda();
            venda.setProduto(produto);
            venda.setProdutoNome(produto.getNome());
            venda.setQuantidade(quantidade);
            venda.setValorUnitario(precoCentavos / 100.0);
            venda.setValorTotal(subtotal / 100.0);
            venda.setFormaPagamento(pedido.formaPagamento());
            venda.setVendedor(vendedor);
            venda.setDataHora(agora);
            venda.setCodigoVenda(codigo);
            vendas.add(venda);

            linhas.add(Map.of(
                    "nome", String.valueOf(produto.getNome()),
                    "quantidade", quantidade,
                    "valorUnitario", precoCentavos / 100.0,
                    "subtotal", subtotal / 100.0));
        }

        long recebido = totalCentavos;
        if ("Dinheiro".equals(pedido.formaPagamento())) {
            recebido = pedido.valorRecebido() != null ? Math.round(pedido.valorRecebido() * 100) : 0;
            if (recebido < totalCentavos) {
                throw new IllegalArgumentException("O valor recebido é menor que o total.");
            }
        }

        vendaRepository.saveAll(vendas);

        Map<String, Object> recibo = new LinkedHashMap<>();
        recibo.put("codigo", codigo);
        recibo.put("dataHora", agora.toString());
        recibo.put("vendedor", vendedor);
        recibo.put("formaPagamento", pedido.formaPagamento());
        recibo.put("itens", linhas);
        recibo.put("total", totalCentavos / 100.0);
        recibo.put("valorRecebido", recebido / 100.0);
        recibo.put("troco", (recebido - totalCentavos) / 100.0);
        return recibo;
    }
}
