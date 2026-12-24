(function(){
  "use strict";

  var Q = new URLSearchParams(location.search);
  var CFG = {
    empresa:  Q.get("empresa")  || "",
    cnpj:     digits(Q.get("cnpj") || ""),
    vidas:    digits(Q.get("vidas") || ""),
    valor:    Q.get("valor")    || "134,90",
    vendedor: Q.get("vendedor") || "Alexandre Martinelli",
    para:     Q.get("para")     || "comercial@risomed.com.br",
    cc:       Q.get("cc")       || "alexandre@armodonto.com,sac@risomed.com.br,patricia@risomed.com.br,anapaula@risomed.com.br"
  };

  // Envio automático: URL do Google Apps Script publicado como "qualquer pessoa".
  // Enquanto estiver "XXXX", o formulário usa só o botão manual de e-mail.
  var ENDPOINT = "XXXX";
  var TOKEN = "rmd-4ee871f0be6c6b5bc5d8";

  var S = {
    empresa:{razao:"",fantasia:"",cnpj:"",ie:"ISENTO",cep:"",endereco:"",bairro:"",cidade:"",uf:"",fone:""},
    rep:{nome:"",cpf:"",rg:"",email:"",celular:"",cargo:""},
    fin:{nome:"",email:"",fone:"",mesmo:true},
    adm:{nome:"",cargo:"",email:"",celular:"",mesmo:true},
    contrato:{vidas:"",inicio:"",dia:"10",tipo:"COMPULSORIO",numero:"",wellhub:true,cobranca:{}}
  };

  function $(id){ return document.getElementById(id); }
  function digits(s){ return (s||"").replace(/\D+/g,""); }

  function mCNPJ(v){ v=digits(v).slice(0,14);
    return v.replace(/^(\d{2})(\d)/,"$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/,"$1.$2.$3")
            .replace(/\.(\d{3})(\d)/,".$1/$2").replace(/(\d{4})(\d)/,"$1-$2"); }
  function mCPF(v){ v=digits(v).slice(0,11);
    return v.replace(/(\d{3})(\d)/,"$1.$2").replace(/(\d{3})\.(\d{3})(\d)/,"$1.$2.$3")
            .replace(/\.(\d{3})(\d{1,2})$/,".$1-$2"); }
  function mFone(v){ v=digits(v).slice(0,11);
    if(v.length<=10) return v.replace(/^(\d{2})(\d)/,"($1) $2").replace(/(\d{4})(\d)/,"$1-$2");
    return v.replace(/^(\d{2})(\d)/,"($1) $2").replace(/(\d{5})(\d)/,"$1-$2"); }
  function mCEP(v){ v=digits(v).slice(0,8); return v.replace(/^(\d{5})(\d)/,"$1-$2"); }
  function fCNPJ(v){ v=digits(v); if(v.length!==14) return v;
    return v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,"$1.$2.$3/$4-$5"); }

  function okCNPJ(v){ v=digits(v); if(v.length!==14||/^(\d)\1{13}$/.test(v)) return false;
    var c=[6,5,4,3,2,9,8,7,6,5,4,3,2], i,s=0;
    for(i=0;i<12;i++) s+=+v[i]*c[i+1];
    var d1=s%11<2?0:11-s%11; if(d1!==+v[12]) return false;
    s=0; for(i=0;i<13;i++) s+=+v[i]*c[i];
    var d2=s%11<2?0:11-s%11; return d2===+v[13]; }
  function okCPF(v){ v=digits(v); if(v.length!==11||/^(\d)\1{10}$/.test(v)) return false;
    var i,s=0; for(i=0;i<9;i++) s+=+v[i]*(10-i);
    var d1=(s*10)%11%10; if(d1!==+v[9]) return false;
    s=0; for(i=0;i<10;i++) s+=+v[i]*(11-i);
    return ((s*10)%11%10)===+v[10]; }
  function okMail(v){ return /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test((v||"").trim()); }

  function nomePessoa(s){
    if(!s) return "";
    var low = ["de","da","do","das","dos","e"];
    return s.toString().toLowerCase().split(/\s+/).map(function(w,i){
      if(!w) return w;
      if(low.indexOf(w)>=0 && i>0) return w;
      return w.charAt(0).toUpperCase()+w.slice(1);
    }).join(" ");
  }
  function nomeFantasia(s){
    if(!s) return "";
    return s.toString().toLowerCase().replace(/(^|\s)\S/g, function(c){ return c.toUpperCase(); })
            .replace(/\bLtda\b/g,"Ltda");
  }

  function go(n){
    document.querySelectorAll(".step").forEach(function(el){ el.classList.toggle("on", +el.dataset.step===n); });
    $("stepn").textContent = n+" de 4";
    $("bar").style.width = (n/4*100)+"%";
    window.scrollTo({top:0,behavior:"smooth"});
  }
  document.addEventListener("click", function(e){
    var b=e.target.closest("[data-back]"); if(b){ go(+b.dataset.back); return; }
    var g=e.target.closest("[data-goto]"); if(g){ go(+g.dataset.goto); }
  });

  var seq=0;
  $("cnpj").addEventListener("input", function(){
    this.value = mCNPJ(this.value);
    var d = digits(this.value);
    $("cnpjErr").classList.remove("on");
    $("found").classList.remove("on");
    $("btnConfirm").classList.add("hidden");
    $("btnEdit").classList.add("hidden");
    $("manual").classList.add("hidden");
    if(d.length===14){
      if(!okCNPJ(d)){ $("cnpjErr").classList.add("on"); $("cnpjHint").textContent="Confira os dígitos."; return; }
      buscar(d);
    }
  });

  function buscar(d){
    var mine = ++seq;
    $("cnpjHint").textContent = "Buscando os dados da empresa…";
    S.empresa.cnpj = d;
    fetchCNPJ(d).then(function(j){
      if(mine!==seq) return;
      if(!j){ manual("Não achei esse CNPJ na base pública. Preencha os dados abaixo."); return; }
      aplicar(j);
    });
  }

  function fetchCNPJ(d){
    var urls = ["https://brasilapi.com.br/api/cnpj/v1/"+d, "https://minhareceita.org/"+d], i=0;
    function attempt(){
      if(i>=urls.length) return Promise.resolve(null);
      return fetch(urls[i++]).then(function(r){
        if(!r.ok) throw new Error("http");
        return r.json();
      }).then(function(j){
        if(!j || !(j.razao_social || j.nome || j.company && j.company.name)) throw new Error("vazio");
        return j;
      }).catch(attempt);
    }
    return attempt().catch(function(){ return null; });
  }

  var SIT = {1:"NULA",2:"ATIVA",3:"SUSPENSA",4:"INAPTA",8:"BAIXADA"};

  function aplicar(j){
    var socios = j.qsa || [];
    var admin = socios.filter(function(s){
      return /ADMINISTRADOR/i.test(s.qualificacao_socio||"");
    })[0] || socios[0];

    var end = [j.logradouro, j.numero].filter(Boolean).join(", ");
    if(j.complemento) end += " — " + j.complemento;

    S.empresa = {
      razao: (j.razao_social||j.nome||"").toUpperCase(),
      fantasia: nomeFantasia(j.nome_fantasia||""),
      cnpj: digits(j.cnpj||S.empresa.cnpj),
      ie: "ISENTO",
      cep: mCEP(j.cep||""),
      endereco: (end||"").toUpperCase(),
      bairro: (j.bairro||"").toUpperCase(),
      cidade: (j.municipio||j.cidade||"").toUpperCase(),
      uf: (j.uf||"").toUpperCase(),
      fone: mFone((j.ddd_telefone_1||j.telefone||"").toString())
    };

    $("fRazao").textContent = S.empresa.razao;
    $("fFantasia").textContent = S.empresa.fantasia ? S.empresa.fantasia : "Sem nome fantasia";
    $("fEnd").textContent = [S.empresa.endereco, S.empresa.bairro,
      S.empresa.cidade && (S.empresa.cidade+"/"+S.empresa.uf), S.empresa.cep].filter(Boolean).join(" · ");
    $("fFone").textContent = S.empresa.fone || "—";

    var sit = typeof j.situacao_cadastral === "number" ? SIT[j.situacao_cadastral] : "";
    var tag = $("situacao");
    if(sit && sit!=="ATIVA"){ tag.textContent = "Situação na Receita: "+sit; tag.className="tag bad"; }
    else { tag.textContent = "Empresa encontrada"; tag.className="tag"; }

    if(admin && admin.nome_socio){
      var nm = nomePessoa(admin.nome_socio);
      $("fSocio").textContent = "Sócio administrador: "+nm+" — o nome já vai preenchido no próximo passo.";
      if(!$("rNome").value){ $("rNome").value = nm; S.rep.nome = nm; }
      if(!$("rCargo").value){ $("rCargo").value = "Sócio-administrador"; S.rep.cargo = "Sócio-administrador"; }
    } else { $("fSocio").textContent=""; }

    $("cnpjHint").textContent = "Confira se é a empresa certa.";
    $("found").classList.add("on");
    $("btnConfirm").classList.remove("hidden");
    $("btnEdit").classList.remove("hidden");
  }

  function manual(msg, preencher){
    $("cnpjHint").textContent = msg;
    $("manual").classList.remove("hidden");
    if(preencher){
      $("mRazao").value=S.empresa.razao; $("mFantasia").value=S.empresa.fantasia;
      $("mIE").value=S.empresa.ie; $("mEnd").value=S.empresa.endereco;
      $("mBairro").value=S.empresa.bairro; $("mCidade").value=S.empresa.cidade;
      $("mUf").value=S.empresa.uf; $("mCep").value=S.empresa.cep; $("mFone").value=S.empresa.fone;
      $("mRazao").focus();
    }
  }

  $("btnConfirm").addEventListener("click", function(){ go(2); });
  $("btnEdit").addEventListener("click", function(){ manual("Ajuste o que precisar e siga.", true); });

  $("btnManual").addEventListener("click", function(){
    if(!$("mRazao").value.trim()){ $("mRazao").classList.add("bad"); $("mRazao").focus(); return; }
    $("mRazao").classList.remove("bad");
    S.empresa.razao = $("mRazao").value.trim().toUpperCase();
    S.empresa.fantasia = $("mFantasia").value.trim();
    S.empresa.ie = $("mIE").value.trim().toUpperCase() || "ISENTO";
    S.empresa.endereco = $("mEnd").value.trim();
    S.empresa.bairro = $("mBairro").value.trim();
    S.empresa.cidade = $("mCidade").value.trim();
    S.empresa.uf = $("mUf").value.trim().toUpperCase();
    S.empresa.cep = $("mCep").value.trim();
    S.empresa.fone = $("mFone").value.trim();
    if(!S.empresa.endereco){ $("mEnd").classList.add("bad"); $("mEnd").focus(); return; }
    if(!S.empresa.bairro){ $("mBairro").classList.add("bad"); $("mBairro").focus(); return; }
    if(digits(S.empresa.cep).length!==8){ $("mCep").classList.add("bad"); $("mCep").focus(); return; }
    if(!S.empresa.cidade){ $("mCidade").classList.add("bad"); $("mCidade").focus(); return; }
    if(!S.empresa.uf){ $("mUf").classList.add("bad"); $("mUf").focus(); return; }
    go(2);
  });

  $("rCpf").addEventListener("input", function(){ this.value = mCPF(this.value); });
  $("rCel").addEventListener("input", function(){ this.value = mFone(this.value); });
  $("fTel").addEventListener("input", function(){ this.value = mFone(this.value); });
  $("rMail").addEventListener("blur", function(){
    $("rMailErr").classList.toggle("on", !!this.value && !okMail(this.value));
  });
  $("swFin").addEventListener("change", function(){
    $("boxFin").classList.toggle("hidden", this.checked);
  });
  $("swAdm").addEventListener("change", function(){
    $("boxAdm").classList.toggle("hidden", this.checked);
  });
  $("aCel").addEventListener("input", function(){ this.value = mFone(this.value); });
  $("cCep").addEventListener("input", function(){ this.value = mCEP(this.value); });
  function comboDe(){
    var v = +digits($("vidas").value)||0, wh = $("swWellhub").checked;
    if(v<1) return "";
    return v<=9 ? (wh?"A+":"A") : (wh?"B":"C");
  }
  function mostraCombo(){
    var c = comboDe();
    $("comboHint").textContent = c ? "Seu contrato sai no Combo "+c+"." : "";
  }
  $("swWellhub").addEventListener("change", mostraCombo);

  function fail(el){ el.classList.add("bad"); el.focus(); return false; }

  $("btn2").addEventListener("click", function(){
    ["rNome","rCpf","rRg","rCel","rMail","rCargo"].forEach(function(id){ $(id).classList.remove("bad"); });
    S.rep.nome = $("rNome").value.trim();
    S.rep.cpf = $("rCpf").value.trim();
    S.rep.email = $("rMail").value.trim();
    S.rep.celular = $("rCel").value.trim();
    S.rep.cargo = $("rCargo").value.trim();
    S.rep.rg = $("rRg").value.trim();
    if(!S.rep.nome) return fail($("rNome"));
    if(!okCPF(S.rep.cpf)) return fail($("rCpf"));
    if(S.rep.rg.length < 5) return fail($("rRg"));
    if(digits(S.rep.celular).length<10) return fail($("rCel"));
    if(!okMail(S.rep.email)) return fail($("rMail"));
    if(!S.rep.cargo) return fail($("rCargo"));

    if($("swFin").checked){
      S.fin = {nome:S.rep.nome, email:S.rep.email, fone:S.rep.celular, mesmo:true};
    } else {
      ["fNome","fMail","fTel"].forEach(function(id){ $(id).classList.remove("bad"); });
      S.fin = {nome:$("fNome").value.trim(), email:$("fMail").value.trim(), fone:$("fTel").value.trim(), mesmo:false};
      if(!S.fin.nome) return fail($("fNome"));
      if(!okMail(S.fin.email)) return fail($("fMail"));
    }

    if($("swAdm").checked){
      S.adm = {nome:S.fin.nome, cargo:S.rep.cargo, email:S.fin.email, celular:S.fin.fone||S.rep.celular, mesmo:true};
    } else {
      ["aNome","aMail"].forEach(function(id){ $(id).classList.remove("bad"); });
      S.adm = {nome:$("aNome").value.trim(), cargo:$("aCargo").value.trim(), email:$("aMail").value.trim(),
               celular:$("aCel").value.trim(), mesmo:false};
      if(!S.adm.nome) return fail($("aNome"));
      if(!okMail(S.adm.email)) return fail($("aMail"));
    }

    if(!$("inicio").value){
      var d = new Date(), y = d.getFullYear(), m = d.getMonth()+2;
      if(m>12){ m=1; y++; }
      $("inicio").value = y+"-"+String(m).padStart(2,"0")+"-01";
    }
    go(3);
  });

  document.querySelectorAll("#segDia button").forEach(function(b){
    b.addEventListener("click", function(){
      document.querySelectorAll("#segDia button").forEach(function(x){ x.classList.remove("on"); });
      this.classList.add("on");
      S.contrato.dia = this.dataset.dia;
    });
  });
  $("vidas").addEventListener("input", function(){ this.classList.remove("bad"); mostraCombo(); });

  $("swCob").addEventListener("change", function(){
    $("boxCob").classList.toggle("hidden", this.checked);
  });
  $("btn3").addEventListener("click", function(){
    var v = digits($("vidas").value);
    if(!v || +v<1) return fail($("vidas"));
    S.contrato.vidas = v;
    S.contrato.inicio = $("inicio").value || "";
    S.contrato.tipo = "COMPULSORIO";
    S.contrato.numero = $("nContrato").value.trim();
    S.contrato.wellhub = $("swWellhub").checked;
    S.contrato.combo = comboDe();
    if($("swCob").checked){
      S.contrato.cobranca = {};
    } else {
      ["cEnd","cCidade","cUf"].forEach(function(id){ $(id).classList.remove("bad"); });
      if(!$("cEnd").value.trim()) return fail($("cEnd"));
      if(!$("cCidade").value.trim()) return fail($("cCidade"));
      if($("cUf").value.trim().length!==2) return fail($("cUf"));
      S.contrato.cobranca = {
        endereco:$("cEnd").value.trim(), bairro:$("cBairro").value.trim(),
        cep:$("cCep").value.trim(), cidade:$("cCidade").value.trim(), uf:$("cUf").value.trim().toUpperCase()
      };
    }
    renderRev();
    go(4);
  });

  function dataBR(iso){
    if(!iso) return "—";
    var p=iso.split("-");
    return p.length===3 ? p[2]+"/"+p[1]+"/"+p[0] : iso;
  }
  function esc(s){ return (s==null?"":String(s)).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }

  function renderRev(){
    $("revEmpresa").innerHTML =
      "<p><b>"+esc(S.empresa.razao)+"</b></p>"+
      "<p>CNPJ "+esc(fCNPJ(S.empresa.cnpj))+" · IE "+esc(S.empresa.ie)+"</p>"+
      "<p>"+esc([S.empresa.endereco, S.empresa.bairro,
        S.empresa.cidade && (S.empresa.cidade+"/"+S.empresa.uf)].filter(Boolean).join(", "))+
        (S.empresa.cep? " · "+esc(S.empresa.cep):"")+"</p>"+
      "<p><small>Grafia como consta na Receita — dá para ajustar em “editar”.</small></p>";

    var p = "<p>"+esc(S.rep.nome)+(S.rep.cargo? " · "+esc(S.rep.cargo):"")+"</p>"+
            "<p>CPF "+esc(S.rep.cpf)+(S.rep.rg? " · RG "+esc(S.rep.rg):"")+"</p>"+
            "<p>"+esc(S.rep.email)+" · "+esc(S.rep.celular)+"</p>";
    p += "<p><small>Financeiro: "+(S.fin.mesmo? "você mesmo" : esc(S.fin.nome)+" · "+esc(S.fin.email))+"</small></p>";
    if(!S.adm.mesmo) p += "<p><small>Contrato no dia a dia: "+esc(S.adm.nome)+" · "+esc(S.adm.email)+"</small></p>";
    else p += "<p><small>Contrato no dia a dia: "+esc(S.adm.nome)+"</small></p>";
    $("revPessoas").innerHTML = p;

    var cobTxt = (S.contrato.cobranca && S.contrato.cobranca.endereco)
      ? esc(S.contrato.cobranca.endereco)+(S.contrato.cobranca.bairro? " — "+esc(S.contrato.cobranca.bairro):"")+
        "<br>"+esc(S.contrato.cobranca.cidade)+" / "+esc(S.contrato.cobranca.uf)+
        (S.contrato.cobranca.cep? " · "+esc(S.contrato.cobranca.cep):"")
      : "o mesmo endereço da empresa";

    $("revContrato").innerHTML =
      "<p><b>"+esc(S.contrato.vidas)+"</b> funcionários elegíveis · <b>Combo "+esc(S.contrato.combo||"—")+"</b>"+
        (S.contrato.wellhub? " · com Wellhub" : " · sem Wellhub")+"</p>"+
      "<p>Início em <b>"+dataBR(S.contrato.inicio)+"</b> · pagamento todo dia <b>"+esc(S.contrato.dia)+"</b></p>"+
      "<p>Número do contrato: "+esc(S.contrato.numero||"a numerar na assinatura")+"</p>"+
      "<p>Cobrança: "+cobTxt+"</p>"+
      "<p>A empresa paga para todos — todo mundo entra no mesmo dia</p>"+
      "<p><small>Valor e vendedor entram com a proposta comercial e não aparecem aqui.</small></p>";
  }

  var AFM = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
             556,556,556,556,556,556,556,556,556,556,
             278,278,584,584,584,556,1015,
             667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,
             278,278,278,469,556,333,
             556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,
             334,260,334,584];
  var ACC = {"á":"a","à":"a","ã":"a","â":"a","ä":"a","é":"e","ê":"e","è":"e","í":"i","ì":"i","ó":"o","ô":"o","õ":"o","ò":"o","ú":"u","ù":"u","ü":"u","ç":"c","ñ":"n"};

  function wchar(ch, size, bold){
    var c = ch;
    if(c.charCodeAt(0)>126){
      var b = ACC[c.toLowerCase()] || "";
      if(!b) return size*0.5;
      c = ch === ch.toUpperCase() && /[A-Z]/.test(ch) ? b.toUpperCase() : b;
    }
    var code = c.charCodeAt(0);
    var w = (code>=32 && code<=126) ? AFM[code-32] : 556;
    if(bold) w = Math.round(w*1.055);
    return w*size/1000;
  }
  function twidth(s, size, bold){
    var t=0; for(var i=0;i<s.length;i++) t+=wchar(s[i], size, bold); return t;
  }
  function wrap(s, size, bold, maxw){
    var words = (s||"").split(/\s+/), out=[], line="";
    words.forEach(function(w){
      var try_ = line ? line+" "+w : w;
      if(twidth(try_, size, bold) > maxw && line){ out.push(line); line = w; }
      else line = try_;
    });
    if(line) out.push(line);
    return out.length ? out : [""];
  }
  function clean(s){
    return String(s==null?"":s)
      .replace(/[\u2018\u2019]/g,"'").replace(/[\u201C\u201D]/g,'"')
      .replace(/[\u2013\u2014]/g,"-").replace(/\u2026/g,"...")
      .replace(/[^\x20-\xFF]/g,"")
      .replace(/[\x7F-\x9F]/g,"");
  }

  function buildPDF(){
    var W=595.28, H=841.89, L=46, R=W-46, colw=(R-L-26)/2;
    var NAVY="0.071 0.098 0.173", GRAY="0.42 0.44 0.47", INK="0.173 0.161 0.161",
        ORANGE="0.980 0.514 0.161", LINE="0.906 0.890 0.855";

    var pages = [[]];            // uma lista de operadores por página
    var ops = pages[0];
    var y = H-46;
    var rodape = 78;             // limite inferior do conteúdo

    function txt(x,yy,size,font,color,s){
      s = clean(s);
      ops.push("BT /"+font+" "+size+" Tf "+color+" rg 1 0 0 1 "+x.toFixed(2)+" "+yy.toFixed(2)+" Tm ("+s.replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)")+") Tj ET");
    }
    function ln(x1,y1,x2,y2,w,color){
      ops.push(w+" w "+color+" RG "+x1.toFixed(2)+" "+y1.toFixed(2)+" m "+x2.toFixed(2)+" "+y2.toFixed(2)+" l S");
    }
    function rect(x,yy,w,h,color){
      ops.push(color+" rg "+x.toFixed(2)+" "+yy.toFixed(2)+" "+w.toFixed(2)+" "+h.toFixed(2)+" re f");
    }

    // nova página
    function novaPagina(){
      ops = []; pages.push(ops); y = H-46;
      // marca discreta de continuação
      txt(L, H-40, 7, "F1", GRAY, "Solicitação de contrato — continuação");
      y = H-64;
    }
    // garante espaço; se não houver, quebra
    function precisa(h){
      if(y - h < rodape){ novaPagina(); return true; }
      return false;
    }

    function sectionLabel(s){
      precisa(26);
      y -= 2;
      txt(L, y, 6.6, "F2", GRAY, s.toUpperCase());
      y -= 3; ln(L, y, R, y, 0.5, LINE); y -= 9;
    }
    function field(x, yy, label, value, width){
      txt(x, yy, 6.2, "F1", GRAY, label.toUpperCase());
      var lines = wrap(value||"—", 9, "F2", width);
      var cy = yy-9.5;
      lines.slice(0,2).forEach(function(t, i){
        txt(x, cy, 9, i===0?"F2":"F1", INK, t); cy -= 9.8;
      });
      return cy;
    }
    // linha com dois campos: devolve o novo y e já garante espaço
    function linha2(l1,v1,l2,v2){
      precisa(30);
      var y0 = y;
      var ya = field(L, y0, l1, v1, colw);
      field(L+colw+26, y0, l2, v2, colw);
      y = Math.min(ya, y0-9.5) - 6;
    }
    function linha1(l1,v1){
      precisa(26);
      var y0 = y;
      var ya = field(L, y0, l1, v1, R-L);
      y = Math.min(ya, y0-9.5) - 6;
    }

    /* cabeçalho da primeira página */
    txt(L, y-14, 21, "F2", NAVY, "Risomed");
    ops.push("0.980 0.514 0.161 RG 2.2 w "+(L+1)+" "+(y-19).toFixed(2)+" m "+(L+56)+" "+(y-20.4).toFixed(2)+" l S");
    txt(L, y-29, 7, "F2", GRAY, "SOLICITAÇÃO DE CONTRATO — PESSOA JURÍDICA");

    var hoje = new Date();
    var hojeBR = String(hoje.getDate()).padStart(2,"0")+"/"+String(hoje.getMonth()+1).padStart(2,"0")+"/"+hoje.getFullYear();
    txt(R-140, y-2, 7, "F1", GRAY, "Emitido em "+hojeBR);
    txt(R-140, y-12, 7, "F1", GRAY, "ANS nº 35.215-2");
    y -= 38;
    ln(L, y, R, y, 1.4, NAVY); y -= 14;

    /* empresa */
    sectionLabel("Empresa");
    linha1("Razão social", S.empresa.razao);
    linha2("CNPJ", fCNPJ(S.empresa.cnpj), "Inscrição estadual", S.empresa.ie);
    linha2("Endereço", S.empresa.endereco, "Bairro", S.empresa.bairro);
    linha2("Cidade", S.empresa.cidade+" / "+S.empresa.uf, "CEP", S.empresa.cep);
    linha2("Telefone", S.empresa.fone, "Nome fantasia", S.empresa.fantasia||"—");

    var cob = S.contrato.cobranca || {};
    if(cob.endereco){
      sectionLabel("Endereço de cobrança");
      linha1("Endereço", cob.endereco + (cob.bairro? " — "+cob.bairro : ""));
      linha2("Cidade", cob.cidade+" / "+cob.uf, "CEP", cob.cep||"—");
    } else {
      sectionLabel("Endereço de cobrança");
      linha1("Endereço", "O mesmo da empresa");
    }

    /* representante */
    sectionLabel("Representante legal");
    linha2("Nome", S.rep.nome, "Cargo", S.rep.cargo);
    linha2("CPF", S.rep.cpf, "RG", S.rep.rg||"—");
    linha2("Celular", S.rep.celular, "E-mail", S.rep.email);

    var fin = S.fin.mesmo ? {nome:S.rep.nome, email:S.rep.email, fone:S.rep.celular, mesmo:true} : S.fin;
    var adm = S.adm.mesmo ? {nome:fin.nome, cargo:S.rep.cargo, email:fin.email, celular:(S.adm.celular||fin.fone||S.rep.celular), mesmo:true} : S.adm;

    sectionLabel("Responsável financeiro");
    linha2("Nome", fin.nome, "Telefone", fin.fone||fin.celular||"—");
    linha1("E-mail", fin.email);

    sectionLabel("Responsável administrativo — movimentação do contrato");
    linha2("Nome", adm.nome, "Cargo", adm.cargo||"—");
    linha2("E-mail", adm.email, "Celular", adm.celular||"—");

    /* condições */
    sectionLabel("Condições");
    linha2("Início do contrato", dataBR(S.contrato.inicio), "Dia de pagamento", "dia "+S.contrato.dia);
    linha2("Forma de contratação", "Coletivo com patrocínio — compulsório", "Pessoas no plano", S.contrato.vidas+" vidas");
    linha2("Wellhub", S.contrato.wellhub? "Incluído" : "Não incluído", "Combo", S.contrato.combo||"—");
    linha2("Número do contrato", S.contrato.numero||"a numerar na assinatura", "Vendedor", CFG.vendedor);

    /* resumo das soluções + assinaturas: ficam juntos na mesma pagina,
       e acima da linha sobra faixa livre para assinar a caneta */
    var GAP_ASSIN = 46;                  // ~1,6 cm de espaco livre acima da linha
    var ABAIXO = 22;                     // nomes abaixo da linha
    var corpo = "Plataforma multibenefícios em saúde corporativa: diagnóstico psicossocial com relatório para a NR-01, acesso aos serviços digitais da Wellhub, telemedicina com mais de 20 especialidades, plano odontológico e desconto em farmácias.";
    var boxPad = 8, lns = wrap(corpo, 8, "F1", R-L-2*boxPad-6);
    var boxH = lns.length*10 + 2*boxPad;
    precisa(boxH + 8 + GAP_ASSIN + ABAIXO + 4);   // se nao couber, quadro e assinaturas descem juntos
    var boxTop = y;
    rect(L, boxTop-boxH, R-L, boxH, "0.969 0.961 0.937");
    rect(L, boxTop-boxH, 2.2, boxH, ORANGE);
    var ty = boxTop-boxPad-7.6;
    lns.forEach(function(t){ txt(L+boxPad+4, ty, 8, "F1", INK, t); ty -= 10; });
    y = boxTop-boxH-8;

    /* assinaturas */
    y -= GAP_ASSIN;
    var sw2 = (R-L-40)/2;
    ln(L, y, L+sw2, y, 0.7, INK);
    ln(R-sw2, y, R, y, 0.7, INK);
    txt(L, y-10, 7.4, "F2", INK, wrap(S.empresa.razao, 7.4, "F2", sw2)[0]);
    txt(L, y-19, 7.4, "F1", GRAY, wrap(S.rep.nome, 7.4, "F1", sw2)[0]);
    txt(R-sw2, y-10, 7.4, "F2", INK, "Risomed");
    txt(R-sw2, y-19, 7.4, "F1", GRAY, "Alexandre Martinelli");

    /* rodapé em cada página */
    pages.forEach(function(pg, idx){
      var antigo = ops; ops = pg;
      ln(L, 62, R, 62, 0.5, LINE);
      txt(L, 52, 6.6, "F1", GRAY, "Risomed Planos Odontológicos Ltda · CNPJ 00.743.507/0001-35 · ANS nº 35.215-2");
      txt(L, 43, 6.6, "F1", GRAY, "(11) 3515-5400 · relacionamento@risomed.com.br · risomed.com.br");
      if(pages.length>1){
        txt(R-40, 43, 6.6, "F1", GRAY, (idx+1)+" / "+pages.length);
      }
      ops = antigo;
    });

    return montaPDF(pages.map(function(pg){ return pg.join("\n"); }), W, H);
  }

  function montaPDF(streams, W, H){
    if(typeof streams === "string") streams = [streams];
    var parts = [], off = 0;
    function push(s){ var b = new Uint8Array(s.length); for(var i=0;i<s.length;i++) b[i]=s.charCodeAt(i)&0xFF;
      parts.push(b); off += b.length; }

    push("%PDF-1.4\n");

    var objs = [], offsets = [];
    // 1 catálogo, 2 páginas, 3 e 4 fontes; depois, por página: objeto da página e conteúdo
    var kids = [];
    for(var k=0;k<streams.length;k++){ kids.push((5+2*k)+" 0 R"); }

    objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[2] = "<< /Type /Pages /Kids ["+kids.join(" ")+"] /Count "+streams.length+" >>";
    objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

    for(var p=0;p<streams.length;p++){
      objs[5+2*p] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W.toFixed(2)+" "+H.toFixed(2)+
        "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+(6+2*p)+" 0 R >>";
      objs[6+2*p] = "STREAM:"+streams[p];
    }

    var totalObjs = 4 + 2*streams.length;
    for(var n=1;n<=totalObjs;n++){
      offsets[n] = off;
      var o = objs[n];
      if(o.indexOf("STREAM:")===0){
        var st = o.substring(7);
        push(n+" 0 obj\n<< /Length "+st.length+" >>\nstream\n"+st+"\nendstream\nendobj\n");
      } else {
        push(n+" 0 obj\n"+o+"\nendobj\n");
      }
    }

    var xref = off;
    push("xref\n0 "+(totalObjs+1)+"\n0000000000 65535 f \n");
    for(var m=1;m<=totalObjs;m++) push(String(offsets[m]).padStart(10,"0")+" 00000 n \n");
    push("trailer\n<< /Size "+(totalObjs+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");

    var total = 0; parts.forEach(function(p){ total += p.length; });
    var out = new Uint8Array(total), po = 0;
    parts.forEach(function(p){ out.set(p, po); po += p.length; });
    return out;
  }

  function pdfBlob(){
    var bytes = window.__pdfBytes || buildPDF();
    window.__pdfBytes = bytes;
    return new Blob([bytes], {type:"application/pdf"});
  }
  function nomeArquivo(){
    return "Solicitacao-de-Contrato-"+((S.empresa.fantasia||S.empresa.razao||"Risomed")
      .replace(/[^\wÀ-ÿ]+/g,"-").replace(/^-|-$/g,""))+".pdf";
  }

  function baixarPDF(){
    var bytes = buildPDF();
    window.__pdfBytes = bytes;
    var blob = new Blob([bytes], {type:"application/pdf"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo();
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 4000);
    return blob;
  }

  function resumoTexto(){
    var fin = S.fin.mesmo ? {nome:S.rep.nome, email:S.rep.email, fone:S.rep.celular, mesmo:true} : S.fin;
    var adm = S.adm.mesmo ? {nome:fin.nome, cargo:S.rep.cargo, email:fin.email, mesmo:true} : S.adm;
    return [
      "Solicitação de contrato PJ — Risomed",
      "",
      "EMPRESA",
      S.empresa.razao + (S.empresa.fantasia ? " ("+S.empresa.fantasia+")" : ""),
      "CNPJ "+fCNPJ(S.empresa.cnpj)+" · IE "+S.empresa.ie,
      [S.empresa.endereco, S.empresa.bairro, S.empresa.cidade+" - "+S.empresa.uf].filter(Boolean).join(", ")+" · CEP "+S.empresa.cep,
      "Telefone: "+S.empresa.fone,
      "",
      "REPRESENTANTE LEGAL",
      S.rep.nome+(S.rep.cargo? " · "+S.rep.cargo : ""),
      "CPF "+S.rep.cpf+(S.rep.rg? " · RG "+S.rep.rg : "")+" · "+S.rep.celular,
      S.rep.email,
      "",
      "FINANCEIRO",
      fin.nome+" · "+fin.email+(fin.fone? " · "+fin.fone : ""),
      "",
      "ADMINISTRATIVO",
      adm.nome+(adm.cargo? " · "+adm.cargo : "")+" · "+adm.email+(adm.celular? " · "+adm.celular : ""),
      "",
      "CONDIÇÕES",
      "Início "+dataBR(S.contrato.inicio)+" · pagamento dia "+S.contrato.dia,
      "Compulsório (a empresa paga para todos)",
      S.contrato.vidas+" vidas",
      "Combo "+(S.contrato.combo||"—")+(S.contrato.wellhub? " (com Wellhub)" : " (sem Wellhub)"),
      "Número do contrato: "+(S.contrato.numero||"a numerar na assinatura"),
      (S.contrato.cobranca && S.contrato.cobranca.endereco)
        ? "Cobrança: "+S.contrato.cobranca.endereco+" — "+S.contrato.cobranca.cidade+"/"+S.contrato.cobranca.uf
        : "Cobrança: mesmo endereço da empresa",
      "",
      "Documento em anexo."
    ].join("\n");
  }

  function b64(bytes){
    var out = "", CH = 0x8000;
    for(var i=0;i<bytes.length;i+=CH){
      out += String.fromCharCode.apply(null, bytes.subarray(i, i+CH));
    }
    return btoa(out);
  }

  // Envia e diz se deu certo: "ok", "falhou" ou "indefinido".
  // O Google exige corpo text/plain (sem preflight) e redirecionamento seguido.
  function enviarAutomatico(){
    var payload = {
      token: TOKEN,
      empresa: S.empresa.razao,
      nomeArquivo: nomeArquivo(),
      texto: resumoTexto(),
      emailCliente: S.rep.email,
      pdf: b64(window.__pdfBytes)
    };

    return fetch(ENDPOINT, {
      method: "POST",
      mode: "cors",
      redirect: "follow",
      headers: {"Content-Type": "text/plain;charset=utf-8"},
      body: "data=" + JSON.stringify(payload)
    })
    .then(function(r){ return r.text(); })
    .then(function(t){
      try {
        var j = JSON.parse(t);
        return (j && j.ok) ? "ok" : "falhou";
      } catch(e){ return "indefinido"; }
    })
    .catch(function(){ return "indefinido"; });
  }

  function finalizar(titulo, lead, nota){
    $("saidaTitulo").textContent = titulo;
    $("saidaLead").textContent = lead;
    $("doneNote").textContent = nota;
    document.querySelectorAll(".step").forEach(function(el){ el.classList.remove("on"); });
    $("done").classList.add("on");
    $("stepn").textContent = "pronto";
    $("bar").style.width = "100%";
    window.scrollTo({top:0,behavior:"smooth"});
  }

  $("btnSend").addEventListener("click", function(){
    try { baixarPDF(); } catch(e){ window.print(); }

    var assunto = "Solicitação de contrato PJ — "+S.empresa.razao;
    var mail = "mailto:"+encodeURIComponent(CFG.para)+
      (CFG.cc? "?cc="+encodeURIComponent(CFG.cc)+"&subject=" : "?subject=")+encodeURIComponent(assunto)+
      "&body="+encodeURIComponent(resumoTexto());

    $("btnPdf").onclick = function(){ baixarPDF(); };
    if(navigator.canShare && navigator.canShare({files:[new File([pdfBlob()], nomeArquivo(), {type:"application/pdf"})]})){
      $("btnShare").classList.remove("hidden");
      $("btnShare").onclick = function(){
        var file = new File([pdfBlob()], nomeArquivo(), {type:"application/pdf"});
        navigator.share({files:[file], title:"Solicitação de contrato — "+S.empresa.razao,
          text:resumoTexto()}).catch(function(){});
      };
    }
    $("btnMail").onclick = function(){ location.href = mail; };
    $("btnCopy").onclick = function(){
      var t = resumoTexto();
      if(navigator.clipboard){
        navigator.clipboard.writeText(t).then(function(){
          $("btnCopy").textContent="Copiado";
          setTimeout(function(){ $("btnCopy").textContent="Copiar os dados"; },1800);
        });
      }
    };

    if(ENDPOINT.indexOf("http") !== 0){
      finalizar("Solicitação pronta",
        "O documento foi baixado. Falta um passo: abra o e-mail já preenchido e anexe o arquivo.",
        "Se o download não abrir, toque em “Baixar de novo”. O arquivo vai para a pasta de downloads do aparelho.");
      return;
    }

    $("btnMail").classList.add("hidden");
    finalizar("Enviando…", "Um instante: estou mandando a solicitação para a Risomed.", "");

    enviarAutomatico().then(function(r){
      if(r === "ok"){
        finalizar("Solicitação enviada",
          "Já mandei para a Risomed com o PDF anexado. Você não precisa fazer nada.",
          "O responsável comercial recebe e responde no mesmo e-mail.");
      } else if(r === "indefinido"){
        finalizar("Solicitação enviada",
          "O documento foi enviado. Se em alguns minutos ninguém da Risomed responder, use o botão abaixo.",
          "Para garantir, baixe o PDF e anexe no e-mail da Risomed.");
        $("btnMail").classList.remove("hidden");
      } else {
        finalizar("Solicitação pronta",
          "Não consegui enviar automaticamente. O documento foi baixado: abra o e-mail já preenchido e anexe o arquivo.",
          "Se o download não abrir, toque em “Baixar de novo”.");
        $("btnMail").classList.remove("hidden");
      }
    });
  });

  /* ---------- prefill pelo link ---------- */
  if(CFG.empresa){
    $("h1a").textContent = "Contrato da "+CFG.empresa;
    $("la").textContent = "Digite o CNPJ da "+CFG.empresa+" e eu busco os dados.";
  }
  if(CFG.vidas){ $("vidas").value = CFG.vidas; }

  if(CFG.cnpj && CFG.cnpj.length===14){
    $("cnpj").value = mCNPJ(CFG.cnpj);
    if(okCNPJ(CFG.cnpj)) buscar(CFG.cnpj);
  } else {
    $("cnpj").focus();
  }
})();
