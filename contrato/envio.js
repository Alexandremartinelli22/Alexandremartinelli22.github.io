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

  function mostrar(titulo, lead, nota, manual) {
    if ($("saidaTitulo")) $("saidaTitulo").textContent = titulo;
    if ($("saidaLead")) $("saidaLead").textContent = lead;
    if ($("doneNote")) $("doneNote").textContent = nota;
    if ($("btnMail")) {
      if (manual) $("btnMail").classList.remove("hidden");
      else $("btnMail").classList.add("hidden");
    }
  }

  var ocupado = false;

  function enviar() {
    var bytes = window.__pdfBytes;
    if (!bytes || ocupado) return;
    ocupado = true;

    var emailCliente = $("rMail") ? $("rMail").value.trim() : "";

    mostrar("Enviando…", "Um instante: estou mandando a solicitação para a Risomed.", "", false);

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
        var ok = false;
        try { ok = !!JSON.parse(t).ok; } catch (e) { ok = false; }
        if (ok) {
          mostrar("Solicitação enviada",
            "Já mandei para a Risomed com o PDF anexado. Você não precisa fazer nada.",
            "O responsável comercial recebe e responde no mesmo e-mail.", false);
        } else {
          mostrar("Solicitação pronta",
            "Não consegui enviar automaticamente. O documento foi baixado: abra o e-mail já preenchido e anexe o arquivo.",
            "Se o download não abrir, toque em “Baixar de novo”.", true);
        }
      })
      .catch(function () {
        mostrar("Solicitação pronta",
          "Não consegui enviar automaticamente. O documento foi baixado: abra o e-mail já preenchido e anexe o arquivo.",
          "Se o download não abrir, toque em “Baixar de novo”.", true);
      });
  }

  document.addEventListener("click", function (e) {
    var alvo = e.target;
    if (!alvo || !alvo.closest) return;
    if (!alvo.closest("#btnSend")) return;
    setTimeout(enviar, 500);
  });
})();
