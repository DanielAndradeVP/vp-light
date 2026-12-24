# Saída DMX

Descubra o equipamento que liga o computador às luzes. `vpl output list` mostra as
redes e os conversores USB encontrados. Peça foto da caixinha se precisar.

| Equipamento | Configuração |
|---|---|
| Interface **Art-Net** (cabo de rede) | `vpl output set --type artnet --universe 0` |
| Conversor **USB tipo Enttec Open / chip FTDI** | `vpl output set --type ftdi --serial <série do list>` |
| Outro conversor USB | não suportado: diga isso e não finja que funciona |

`output set` com o VP Light aberto exige o Modo Configuração.

- O universo 0 do Art-Net é o "universo 1" na maioria dos aparelhos e softwares.
- Art-Net no Windows: na primeira vez o firewall pode perguntar; o usuário deve
  permitir o VP Light em redes privadas.
- Se o Lumikit usava "Art-Net para USB" com um programa ponte, o VP Light pode usar
  a mesma ponte (saída artnet) — confirme que ela está aberta.
- FTDI: o Lumikit ou outro programa aberto pode estar segurando o conversor. Feche-o.
