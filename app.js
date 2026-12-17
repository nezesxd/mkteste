// Firebase SDK modular via CDN. Configure firebaseConfig in config.js.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, getDocs, addDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, IMGBB_API_KEY, ADMIN_EMAIL } from "./config.js";

const appFirebase = initializeApp(firebaseConfig);
const auth = getAuth(appFirebase);
const db = getFirestore(appFirebase);
const $ = (id) => document.getElementById(id);
const brl = (v) => Number(v || 0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const dateBR = (v) => v ? new Date(v+"T00:00:00").toLocaleDateString("pt-BR") : "—";
const today = () => new Date().toISOString().slice(0,10);
let clients = [], loans = [], currentUser = null, faceUrl = "", rgUrl = "";
const clientCol = collection(db,"clients"), loanCol = collection(db,"loans");

let toastTimer;
function toast(message,type="info"){const el=$("toast");el.textContent=message;el.className=`toast show ${type}`;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3400)}
function confirmInternal(message,title="Confirmar ação"){
  return new Promise(resolve=>{
    const dialog=$("confirmDialog");$("confirmTitle").textContent=title;$("confirmMessage").textContent=message;
    const yes=$("confirmYes"), no=$("confirmNo");
    const cleanup=()=>{yes.removeEventListener("click",accept);no.removeEventListener("click",cancel);dialog.removeEventListener("cancel",cancel)};
    const accept=()=>{cleanup();dialog.close();resolve(true)};
    const cancel=()=>{cleanup();dialog.close();resolve(false)};
    yes.addEventListener("click",accept);no.addEventListener("click",cancel);dialog.addEventListener("cancel",cancel);dialog.showModal();
  });
}
function calc(amount,rate){const interest=Number(amount||0)*Number(rate||0)/100;return {interest,total:Number(amount||0)+interest}}
function statusOf(loan){if(loan.paid)return "paid";return loan.dueDate<today()?"late":"active"}
function statusHTML(s){return `<span class="status ${s}">${s==="paid"?"Quitado":s==="late"?"Em atraso":"Em aberto"}</span>`}
function safe(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function clientById(id){return clients.find(c=>c.id===id)}
function loanPerson(loan){return clientById(loan.clientId)?.name||"Cliente removido"}
function renderNotifications(){
  const limit=new Date();limit.setDate(limit.getDate()+3);const limitISO=limit.toISOString().slice(0,10);
  const pending=loans.filter(l=>!l.paid && l.dueDate && l.dueDate<=limitISO).sort((a,b)=>(a.dueDate||"").localeCompare(b.dueDate||""));
  const overdue=pending.filter(l=>l.dueDate<today());
  const overdueTotal=overdue.reduce((sum,l)=>sum+calc(l.amount,l.rate).total,0);
  $("notificationCount").textContent=pending.length;
  $("notificationSummary").textContent=pending.length?`${pending.length} aviso(s): vencidos, vencendo hoje ou nos próximos 3 dias.`:"Nenhum vencimento próximo.";
  $("notificationList").innerHTML=pending.length?pending.map(l=>{const state=l.dueDate<today()?"Vencido":l.dueDate===today()?"Vence hoje":"Vence em breve";const cls=l.dueDate<today()?"overdue":l.dueDate===today()?"due-today":"upcoming";return `<article class="notification-item ${cls}"><div class="notification-symbol">${l.dueDate<today()?"!":l.dueDate===today()?"◷":"•"}</div><div class="notification-copy"><b>${safe(loanPerson(l))}</b><span>${state} • ${dateBR(l.dueDate)}</span></div><strong>${brl(calc(l.amount,l.rate).total)}</strong></article>`}).join(""):'<p class="empty">Nenhum vencimento próximo.</p>';
  const alertPanel=$("internalAlertPanel");
  if(overdue.length){alertPanel.classList.remove("hidden");$("internalAlertText").textContent=`${overdue.length} empréstimo(s) em atraso. Total previsto a receber: ${brl(overdueTotal)}.`}
  else{alertPanel.classList.add("hidden");$("internalAlertText").textContent="Nenhum alerta crítico."}
}

onAuthStateChanged(auth, async user=>{
  currentUser=user;
  if(user){
    if(ADMIN_EMAIL && user.email.toLowerCase()!==ADMIN_EMAIL.toLowerCase()){
      await signOut(auth); $("loginError").textContent="Esta conta não está autorizada."; return;
    }
    $("loginScreen").classList.add("hidden");$("app").classList.remove("hidden");$("adminEmail").textContent=user.email||"Administrador";
    await loadData();
  }else{$("app").classList.add("hidden");$("loginScreen").classList.remove("hidden")}
});
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();$("loginError").textContent="";
  try{await signInWithEmailAndPassword(auth,$("loginEmail").value.trim(),$("loginPassword").value)}catch(err){$("loginError").textContent=authError(err.code)}
});
function authError(code){const map={"auth/invalid-credential":"E-mail ou senha incorretos.","auth/user-not-found":"Usuário não encontrado.","auth/wrong-password":"Senha incorreta.","auth/too-many-requests":"Muitas tentativas. Aguarde e tente novamente.","auth/invalid-email":"E-mail inválido."};return map[code]||"Não foi possível entrar. Confira seus dados."}
$("logoutBtn").onclick=()=>signOut(auth);

async function loadData(){
  try{
    const [cs,ls]=await Promise.all([getDocs(query(clientCol,orderBy("createdAt","desc"))),getDocs(query(loanCol,orderBy("createdAt","desc")))]);
    clients=cs.docs.map(d=>({id:d.id,...d.data()}));loans=ls.docs.map(d=>({id:d.id,...d.data()}));
    renderAll();
  }catch(err){console.error(err);toast("Erro ao carregar dados. Verifique as regras do Firestore.");}
}
function renderAll(){renderDashboard();renderClients();renderLoans();renderDue();renderNotifications();populateClientSelect()}
$("interestMonth").value=today().slice(0,7);
$("interestMonth").addEventListener("change",renderDashboard);
function renderDashboard(){
  $("statClients").textContent=clients.length;
  $("statPrincipal").textContent=brl(loans.filter(l=>!l.paid).reduce((s,l)=>s+Number(l.amount||0),0));
  $("statExpected").textContent=brl(loans.filter(l=>!l.paid).reduce((s,l)=>s+calc(l.amount,l.rate).total,0));
  $("statLate").textContent=loans.filter(l=>statusOf(l)==="late").length;
  const selectedMonth=$("interestMonth").value || today().slice(0,7);
  const interestReceived=loans
    .filter(l=>l.paid && typeof l.paidAt==="string" && l.paidAt.slice(0,7)===selectedMonth)
    .reduce((sum,l)=>sum+calc(l.amount,l.rate).interest,0);
  $("statInterestReceived").textContent=brl(interestReceived);
  const list=loans.slice(0,6);$("recentLoans").innerHTML=list.map(l=>`<tr><td><div class="person-cell">${safe(loanPerson(l))}</div></td><td>${brl(l.amount)}</td><td>${Number(l.rate||0)}%</td><td><b>${brl(calc(l.amount,l.rate).total)}</b></td><td>${dateBR(l.dueDate)}</td><td>${statusHTML(statusOf(l))}</td></tr>`).join("");
  $("recentEmpty").classList.toggle("hidden",list.length>0);
}
function renderClients(){
  const term=$("clientSearch").value.toLowerCase();
  const filtered=clients.filter(c=>c.name?.toLowerCase().includes(term));
  $("clientsGrid").innerHTML=filtered.map(c=>{
    const own=loans.filter(l=>l.clientId===c.id&&!l.paid), total=own.reduce((s,l)=>s+calc(l.amount,l.rate).total,0);
    return `<article class="client-card"><div class="client-head"><img class="client-photo" src="${safe(c.faceUrl||"")}" onerror="this.style.visibility='hidden'" alt=""><div><b>${safe(c.name)}</b><small>${safe(c.phone||"Sem telefone")}</small></div></div><div class="client-meta"><div><small>Em aberto</small><strong>${own.length}</strong></div><div><small>Total previsto</small><strong>${brl(total)}</strong></div></div><div class="card-actions"><button class="small-btn" data-detail="${c.id}">Ver ficha</button><button class="small-btn" data-edit-client="${c.id}">Editar</button><button class="small-btn danger" data-delete-client="${c.id}">Excluir</button></div></article>`
  }).join("");
  $("clientsEmpty").classList.toggle("hidden",filtered.length>0);
}
function renderLoans(){
  const term=$("loanSearch").value.toLowerCase(), filter=$("loanFilter").value;
  const filtered=loans.filter(l=>loanPerson(l).toLowerCase().includes(term)&&(filter==="all"||statusOf(l)===filter));
  $("loansTable").innerHTML=filtered.map(l=>`<tr><td><b>${safe(loanPerson(l))}</b></td><td>${dateBR(l.startDate)}</td><td>${brl(l.amount)}</td><td>${Number(l.rate||0)}%</td><td><b>${brl(calc(l.amount,l.rate).total)}</b></td><td>${dateBR(l.dueDate)}</td><td>${statusHTML(statusOf(l))}</td><td><button class="small-btn" data-edit-loan="${l.id}">Editar</button> <button class="small-btn danger" data-delete-loan="${l.id}">Excluir</button></td></tr>`).join("");
  $("loansEmpty").classList.toggle("hidden",filtered.length>0);
}
function renderDue(){
  const pending=loans.filter(l=>!l.paid).sort((a,b)=>(a.dueDate||"").localeCompare(b.dueDate||""));
  $("dueTable").innerHTML=pending.map(l=>`<tr><td><b>${safe(loanPerson(l))}</b></td><td>${safe(clientById(l.clientId)?.phone||"—")}</td><td>${dateBR(l.dueDate)}</td><td><b>${brl(calc(l.amount,l.rate).total)}</b></td><td>${statusHTML(statusOf(l))}</td></tr>`).join("");
  $("dueEmpty").classList.toggle("hidden",pending.length>0);
}
function populateClientSelect(selected=""){
  $("loanClient").innerHTML='<option value="">Selecione um cliente</option>'+clients.map(c=>`<option value="${c.id}" ${c.id===selected?"selected":""}>${safe(c.name)}</option>`).join("");
}

function showPage(page){
  ["dashboard","clients","loans","due"].forEach(p=>$(p+"Page").classList.toggle("hidden",p!==page));
  document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
  const titles={dashboard:"Visão geral",clients:"Clientes",loans:"Empréstimos",due:"Vencimentos"};
  $("pageTitle").textContent=titles[page];$("sidebar").classList.remove("open");
}
document.querySelectorAll(".nav-link").forEach(b=>b.onclick=()=>showPage(b.dataset.page));
document.querySelectorAll("[data-goto]").forEach(b=>b.onclick=()=>showPage(b.dataset.goto));
$("menuBtn").onclick=()=>$("sidebar").classList.toggle("open");
$("newClientTop").onclick=()=>openClient();$("newClientBtn").onclick=()=>openClient();$("newLoanBtn").onclick=()=>openLoan();
$("clientSearch").oninput=renderClients;$("loanSearch").oninput=renderLoans;$("loanFilter").onchange=renderLoans;
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());

function openClient(c=null){
  $("clientForm").reset();$("clientError").textContent="";$("clientId").value=c?.id||"";faceUrl=c?.faceUrl||"";rgUrl=c?.rgUrl||"";
  $("clientModalTitle").textContent=c?"Editar cliente":"Cadastrar cliente";$("saveClientBtn").textContent=c?"Salvar alterações":"Salvar cliente";
  $("clientName").value=c?.name||"";$("clientPhone").value=c?.phone||"";
  setPreview("face",faceUrl);setPreview("rg",rgUrl);$("faceFile").value="";$("rgFile").value="";
  $("clientDialog").showModal();
}
function setPreview(which,url){const img=$(which+"Preview"),name=$(which+"Name");if(url){img.src=url;img.classList.remove("hidden");name.textContent="Imagem cadastrada"}else{img.removeAttribute("src");img.classList.add("hidden");name.textContent="Selecionar imagem"}}
async function uploadImg(file){
  if(!IMGBB_API_KEY||IMGBB_API_KEY==="COLOQUE_SUA_CHAVE_AQUI")throw new Error("Configure a chave da API do ImgBB no arquivo config.js.");
  const data=new FormData();data.append("image",file);
  const res=await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(IMGBB_API_KEY)}`,{method:"POST",body:data});
  const json=await res.json();if(!res.ok||!json.success)throw new Error(json.error?.message||"Falha ao enviar imagem ao ImgBB.");
  return json.data.url;
}
$("faceFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>8*1024*1024)throw new Error("Imagem deve ter até 8 MB.");$("faceName").textContent="Enviando...";faceUrl=await uploadImg(f);setPreview("face",faceUrl);toast("Foto do rosto enviada.")}catch(err){$("clientError").textContent=err.message}};
$("rgFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>8*1024*1024)throw new Error("Imagem deve ter até 8 MB.");$("rgName").textContent="Enviando...";rgUrl=await uploadImg(f);setPreview("rg",rgUrl);toast("Imagem do RG enviada.")}catch(err){$("clientError").textContent=err.message}};
$("clientForm").onsubmit=async e=>{
  e.preventDefault();$("clientError").textContent="";
  const payload={name:$("clientName").value.trim(),phone:$("clientPhone").value.trim(),faceUrl,rgUrl,updatedAt:serverTimestamp()};
  if(!payload.name)return;
  $("saveClientBtn").disabled=true;
  try{const id=$("clientId").value;if(id)await updateDoc(doc(db,"clients",id),payload);else await addDoc(clientCol,{...payload,createdAt:serverTimestamp(),createdBy:currentUser.uid});$("clientDialog").close();await loadData();toast(id?"Cliente atualizado.":"Cliente cadastrado.");}
  catch(err){console.error(err);$("clientError").textContent="Não foi possível salvar. Confira a conexão e as regras do Firebase."}
  finally{$("saveClientBtn").disabled=false}
};
function openLoan(l=null){
  $("loanForm").reset();$("loanError").textContent="";$("loanId").value=l?.id||"";populateClientSelect(l?.clientId||"");
  $("loanModalTitle").textContent=l?"Editar empréstimo":"Novo empréstimo";$("saveLoanBtn").textContent=l?"Salvar alterações":"Salvar empréstimo";
  $("loanAmount").value=l?.amount??"";$("loanRate").value=l?.rate??"";$("loanStart").value=l?.startDate||today();$("loanDue").value=l?.dueDate||"";$("loanNotes").value=l?.notes||"";$("loanPaid").checked=!!l?.paid;
  $("loanPaidDate").value=l?.paidAt||today();$("paidDateWrap").classList.toggle("hidden",!$("loanPaid").checked);
  updateCalculation();$("loanDialog").showModal();
}
function updateCalculation(){const x=calc($("loanAmount").value,$("loanRate").value);$("calcInterest").textContent=brl(x.interest);$("calcTotal").textContent=brl(x.total)}
$("loanAmount").oninput=updateCalculation;$("loanRate").oninput=updateCalculation;
$("loanPaid").addEventListener("change",()=>{
  $("paidDateWrap").classList.toggle("hidden",!$("loanPaid").checked);
  if($("loanPaid").checked && !$("loanPaidDate").value)$("loanPaidDate").value=today();
});
$("loanForm").onsubmit=async e=>{
  e.preventDefault();$("loanError").textContent="";
  const amount=Number($("loanAmount").value),rate=Number($("loanRate").value),startDate=$("loanStart").value,dueDate=$("loanDue").value;
  if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(rate)||rate<0){$("loanError").textContent="Informe valores válidos.";return}
  if(dueDate<startDate){$("loanError").textContent="A data de devolução não pode ser anterior à data do saque.";return}
  const paid=$("loanPaid").checked;
  const paidAt=paid?($("loanPaidDate").value||today()):null;
  if(paid && paidAt<startDate){$("loanError").textContent="A data do recebimento não pode ser anterior à data do saque.";return}
  const payload={clientId:$("loanClient").value,amount,rate,startDate,dueDate,notes:$("loanNotes").value.trim(),paid,paidAt,updatedAt:serverTimestamp()};
  if(!payload.clientId){$("loanError").textContent="Selecione um cliente.";return}
  $("saveLoanBtn").disabled=true;
  try{const id=$("loanId").value;if(id)await updateDoc(doc(db,"loans",id),payload);else await addDoc(loanCol,{...payload,createdAt:serverTimestamp(),createdBy:currentUser.uid});$("loanDialog").close();await loadData();toast(id?"Empréstimo atualizado.":"Empréstimo cadastrado.");}
  catch(err){console.error(err);$("loanError").textContent="Não foi possível salvar o empréstimo."}
  finally{$("saveLoanBtn").disabled=false}
};

document.addEventListener("click",async e=>{
  const t=e.target.closest("button");if(!t)return;
  if(t.dataset.editClient){const c=clientById(t.dataset.editClient);if(c)openClient(c)}
  if(t.dataset.editLoan){const l=loans.find(x=>x.id===t.dataset.editLoan);if(l)openLoan(l)}
  if(t.dataset.deleteLoan){const l=loans.find(x=>x.id===t.dataset.deleteLoan);if(l&&await confirmInternal(`Excluir o empréstimo de ${loanPerson(l)}? Essa ação não pode ser desfeita.`,"Excluir empréstimo?")){try{await deleteDoc(doc(db,"loans",l.id));await loadData();toast("Empréstimo excluído.")}catch{toast("Erro ao excluir empréstimo.")}}}
  if(t.dataset.deleteClient){const c=clientById(t.dataset.deleteClient);if(!c)return;const has=loans.some(l=>l.clientId===c.id);if(has){toast("Este cliente possui empréstimos vinculados. Exclua ou transfira os empréstimos antes de excluir o cadastro.","warning");return}if(await confirmInternal(`Excluir o cadastro de ${c.name}?`,"Excluir cliente?")){try{await deleteDoc(doc(db,"clients",c.id));await loadData();toast("Cliente excluído.")}catch{toast("Erro ao excluir cliente.")}}}
  if(t.dataset.detail){const c=clientById(t.dataset.detail);if(c)showDetails(c)}
});
function showDetails(c){
  const own=loans.filter(l=>l.clientId===c.id);
  $("detailContent").innerHTML=`<div class="detail-profile"><img src="${safe(c.faceUrl||"")}" onerror="this.style.visibility='hidden'" alt=""><div><h3>${safe(c.name)}</h3><p>${safe(c.phone||"Telefone não informado")}</p></div></div>
  ${c.rgUrl?`<div class="detail-images"><div><small>Documento RG</small><a href="${safe(c.rgUrl)}" target="_blank" rel="noopener">Abrir imagem do RG ↗</a></div></div>`:""}
  <h3 style="font-size:13px">Histórico de empréstimos (${own.length})</h3>
  ${own.length?own.map(l=>{const x=calc(l.amount,l.rate);return `<div class="detail-loan"><h4>Empréstimo • ${dateBR(l.startDate)} ${statusHTML(statusOf(l))}</h4><div class="detail-loan-grid"><div><small>Valor emprestado</small><b>${brl(l.amount)}</b></div><div><small>Juros (${l.rate}%)</small><b>${brl(x.interest)}</b></div><div><small>Total previsto</small><b>${brl(x.total)}</b></div><div><small>Devolução</small><b>${dateBR(l.dueDate)}</b></div></div>${l.notes?`<p style="font-size:10px;margin:10px 0 0">${safe(l.notes)}</p>`:""}</div>`}).join(""):'<p class="muted">Nenhum empréstimo cadastrado para este cliente.</p>'}`;
  $("detailDialog").showModal();
}
