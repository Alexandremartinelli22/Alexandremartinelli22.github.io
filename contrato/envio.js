/* Risomed - envio automatico da solicitacao de contrato.
   Carregado depois de app.js: envia o PDF por e-mail e gera o contrato
   preenchido a partir do modelo (contrato-modelo.docx no Drive). */
(function () {
  "use strict";

  var ENDPOINT = "https://script.google.com/macros/s/AKfycbzX5tLbU9zCAxywniorh5JNobdNqGohzIMrgvbrW1tVegRtfEDTuv-zmPxuChOpeA58HQ/exec";
  var TOKEN = "rmd-4ee871f0be6c6b5bc5d8";

  var MESES = ["janeiro","fevereiro","março","abril","maio","junho",
               "julho","agosto","setembro","outubro","novembro","dezembro"];

  function $(id) { return document.getElementById(id); }

  function txt(el) {
    if (!el) return "";
    return (el.innerText || el.textContent || "").replace(/\u00a0/g, " ").trim();
  }

  function val(id) {
    var e = $(id);
    return e ? String(e.value || "").trim() : "";
  }

  function empresaNome() {
    var r = $("fRazao");
    if (r && r.textContent.trim()) return r.textContent.trim();
    var b = $("revEmpresa") ? $("revEmpresa").querySelector("b") : null;
    return b ? b.textContent.trim() : "Empresa";
  }

  function resumo() {
    return [
      "Solicitação de contrato PJ — Risomed",
      "",
      "EMPRESA",
      txt($("revEmpresa")),
      "",
      "PESSOAS",
      txt($("revPessoas")),
      "",
      "CONTRATO",
      txt($("revContrato")),
      "",
      "Documento em anexo."
    ].join("\n");
  }

  function b64(bytes) {
    var out = "", CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(out);
  }

  function nomeArquivo() {
    var n = empresaNome().replace(/[^\w]+/g, "-");
    return "Solicitacao-de-Contrato-" + n + ".pdf";
  }

  /* ---------- dados do contrato (modelo com marcadores) ---------- */

  function partesEndereco() {
    // app.js monta: endereco · bairro · CIDADE/UF · CEP
    var out = { endereco: "", bairro: "", cidade: "", estado: "", cep: "" };
    txt($("fEnd")).split(" · ").filter(Boolean).forEach(function (v) {
      if (/^\d{5}-\d{3}$/.test(v)) out.cep = v;
      else if (v.indexOf("/") > -1) {
        var a = v.split("/");
        out.cidade = a[0] || "";
        out.estado = a[1] || "";
      } else if (!out.endereco) out.endereco = v;
      else if (!out.bairro) out.bairro = v;
    });
    return out;
  }

  function dataLonga(d) {
    return d.getDate() + " de " + MESES[d.getMonth()] + " de " + d.getFullYear();
  }

  function isoParaBR(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : iso;
  }

  function fimDaVigencia(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    if (p.length !== 3) return "";
    var d = new Date(+p[0] + 1, +p[1] - 1, +p[2]);
    d.setDate(d.getDate() - 1);
    return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear();
  }

  function camposContrato() {
    var end = partesEndereco();
    var fantasia = txt($("fFantasia"));
    if (fantasia === "Sem nome fantasia") fantasia = "";

    var ie = "ISENTO";
    var ps = $("revEmpresa") ? $("revEmpresa").querySelectorAll("p") : [];
    for (var i = 0; i < ps.length; i++) {
      var t = (ps[i].textContent || "").trim();
      if (/(^|·)\s*IE\b/.test(t)) {
        var m = t.match(/IE\s+([^·]+)/);
        if (m) { ie = m[1].trim(); break; }
      }
    }

    var rep = {
      nome: val("rNome"), cpf: val("rCpf"), rg: val("rRg"), email: val("rMail"),
      celular: val("rCel"), cargo: val("rCargo")
    };

    var fin = $("swFin") && $("swFin").checked
      ? { nome: rep.nome, email: rep.email, fone: rep.celular }
      : { nome: val("fNome"), email: val("fMail"), fone: val("fTel") };

    var adm = $("swAdm") && $("swAdm").checked
      ? { nome: fin.nome, cargo: rep.cargo, email: fin.email, celular: fin.fone || rep.celular }
      : { nome: val("aNome"), cargo: val("aCargo"), email: val("aMail"), celular: val("aCel") };

    var dia = "";
    var b = document.querySelector("#segDia button.on");
    if (b) dia = b.dataset.dia || "";

    var inicio = val("inicio");
    var numeroContrato = val("nContrato");

    // endereco de cobranca (vazio = mesmo da empresa)
    var cob = {};
    if ($("swCob") && !$("swCob").checked) {
      cob = {
        endereco: val("cEnd"), bairro: val("cBairro"), cep: val("cCep"),
        cidade: val("cCidade"), uf: val("cUf")
      };
    }

    // Combo sai do numero de funcionarios elegíveis + Wellhub (mesma regra do app.js)
    var cv = +String(val("vidas") || "").replace(/\D+/g, "") || 0;
    var cw = $("swWellhub") ? $("swWellhub").checked : true;
    var combo = "";
    if (cv > 0) combo = cv <= 9 ? (cw ? "AP" : "A") : (cw ? "B" : "C");

    return {
      nome_fantasia: fantasia || empresaNome(),
      razao_social: empresaNome(),
      cnpj: val("cnpj"),
      ie: ie,
      representante: rep.nome,
      email: rep.email,
      celular: rep.celular,
      cargo: rep.cargo,
      cpf: rep.cpf,
      rg: rep.rg,
      contrato_numero: numeroContrato || "____________",

      endereco: end.endereco,
      bairro: end.bairro,
      cidade: end.cidade,
      estado: end.estado,
      cep: end.cep,
      endereco_cobranca: cob.endereco
        ? [cob.endereco, cob.bairro, (cob.cidade||"")+(cob.uf? "/"+cob.uf : ""), cob.cep].filter(Boolean).join(" · ")
        : [end.endereco, end.bairro, end.cidade+"/"+end.estado, end.cep].filter(Boolean).join(" · "),
      rh_nome: adm.nome,
      rh_email: adm.email,
      rh_celular: adm.celular || fin.fone || rep.celular,
      dia_pagamento: dia,
      vigencia_inicio: isoParaBR(inicio),
      vigencia_fim: fimDaVigencia(inicio),
      data_assinatura: dataLonga(new Date()),
      wellhub: ($("swWellhub") && $("swWellhub").checked) ? "Incluído" : "Não incluído",
      combo_nome: combo === "AP" ? "A+" : (combo || ""),
      check_A: combo === "A" ? "X" : "",
      check_AP: combo === "AP" ? "X" : "",
      check_B: combo === "B" ? "X" : "",
      check_C: combo === "C" ? "X" : ""
    };
  }

  function pintar(titulo, lead, nota, manual) {
    if ($("saidaTitulo")) $("saidaTitulo").textContent = titulo;
    if ($("saidaLead")) $("saidaLead").textContent = lead;
    if ($("doneNote")) $("doneNote").textContent = nota;
    if ($("btnMail")) {
      if (manual) $("btnMail").classList.remove("hidden");
      else $("btnMail").classList.add("hidden");
    }
  }

  /* O app.js tem um handler antigo no mesmo botao, sem endpoint, e escreve na
     tela depois deste. Reafirmamos o resultado para a mensagem certa ficar. */
  var resultado = null;
  function mostrar(titulo, lead, nota, manual) {
    resultado = [titulo, lead, nota, manual];
    pintar(titulo, lead, nota, manual);
    if (titulo === "Enviando…") return;
    [400, 1200, 2500].forEach(function (ms) {
      setTimeout(function () { if (resultado) pintar.apply(null, resultado); }, ms);
    });
  }

  var ocupado = false;

  function baixarDeNovo() {
    var bytes = window.__pdfBytes;
    if (!bytes) return;
    var blob = new Blob([bytes], { type: "application/pdf" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nomeArquivo();
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
  }

  function copiarDados() {
    var b = $("btnCopy");
    if (navigator.clipboard) {
      navigator.clipboard.writeText(resumo()).then(function () {
        if (b) { b.textContent = "Copiado"; setTimeout(function () { b.textContent = "Copiar os dados"; }, 1800); }
      });
    }
  }

  var ESPERA = "Estou gerando o contrato e mandando para assinatura. Leva até um minuto: não feche esta tela.";

  function enviar() {
    var bytes = window.__pdfBytes;
    if (!bytes || ocupado) return;
    ocupado = true;

    var emailCliente = $("rMail") ? $("rMail").value.trim() : "";

    mostrar("Enviando…", ESPERA, "", false);

    var payload = {
      token: TOKEN,
      empresa: empresaNome(),
      nomeArquivo: nomeArquivo(),
      texto: resumo(),
      emailCliente: emailCliente,
      pdf: b64(bytes),
      campos: camposContrato()
    };

    fetch(ENDPOINT, {
      method: "POST",
      mode: "cors",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: "data=" + JSON.stringify(payload)
    })
      .then(function (r) { return r.text(); })
      .then(function (t) {
        var j = null;
        try { j = JSON.parse(t); } catch (e) { j = null; }

        if (j && j.ok) {
          var assinou = !!(j.d4sign && j.d4sign.ok);
          mostrar("Solicitação enviada",
            "Chegou na Risomed" + (j.contrato ? " e o contrato já foi gerado" : "") +
              (assinou ? ", com o envio para assinatura feito." : "."),
            j.d4sign && j.d4sign.aviso
              ? "Atenção: " + j.d4sign.aviso + ". Avise a Risomed pelo e-mail."
              : (assinou
              ? "Agora é com você: vai chegar um e-mail da D4Sign para assinar. Se não aparecer em alguns minutos, olhe o spam ou o lixo eletrônico."
              : (j.d4sign && j.d4sign.erro
                  ? "Falta o envio para assinatura (" + j.d4sign.erro + "). A Risomed resolve pelo e-mail que já recebeu e avisa você."
                  : "O responsável comercial recebe e responde no mesmo e-mail.")),
            false);
        } else if (j && j.erro) {
          mostrar("Não foi possível concluir",
            "A Risomed não recebeu: " + j.erro,
            "O documento foi baixado. Abra o e-mail já preenchido e anexe o arquivo.", true);
        } else {
          mostrar("Solicitação enviada",
            "O documento foi enviado. Se em alguns minutos ninguém da Risomed responder, use o botão abaixo.",
            "Para garantir, baixe o PDF e anexe no e-mail da Risomed.", true);
        }
      })
      .catch(function () {
        mostrar("Solicitação enviada",
          "O documento foi enviado. Se em alguns minutos ninguém da Risomed responder, use o botão abaixo.",
          "Para garantir, baixe o PDF e anexe no e-mail da Risomed.", true);
      });
  }

  /* O app.js registra um handler proprio no botao de enviar, com endpoint
     vazio ("XXXX"): ele baixa o PDF, escreve "nao consegui enviar" por cima da
     mensagem certa e nao envia nada. Nao da para remover um listener de fora,
     mas da para trocar o botao por um clone — clone nao carrega listeners. O
     envio daqui continua funcionando porque ele escuta o clique no document. */
  (function tirarHandlerAntigo() {
    var velho = $("btnSend");
    if (!velho || velho.getAttribute("data-envio-novo") === "1") return;
    var novoBtn = velho.cloneNode(true);
    novoBtn.setAttribute("data-envio-novo", "1");
    if (velho.parentNode) velho.parentNode.replaceChild(novoBtn, velho);
  })();

  document.addEventListener("click", function (e) {
    var alvo = e.target;
    if (!alvo || !alvo.closest) return;
    if (alvo.closest("#btnPdf")) { baixarDeNovo(); return; }
    if (alvo.closest("#btnCopy")) { copiarDados(); return; }
    if (!alvo.closest("#btnSend")) return;
    setTimeout(enviar, 500);
  });
})();
