const $ = (s) => document.querySelector(s);
let currentUser = null, allMovies = [], activeMovie = null, toastTimer;
const esc = (s="") => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function api(url, options={}) {
  const res = await fetch(url,{credentials:"same-origin",headers:{"Content-Type":"application/json",...(options.headers||{})},...options});
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error||"Bir hata oluştu.");
  return data;
}
function toast(message){const t=$("#toast");t.textContent=message;t.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),2600)}
function openModal(html){$("#modalContent").innerHTML=html;$("#modal").classList.remove("hidden")}
function closeModal(){$("#modal").classList.add("hidden");$("#modalContent").innerHTML=""}
function card(m){return `<article class="movie-card" data-id="${m.id}">
  <div class="poster-wrap"><span class="card-badge">${m.type==="series"?"DİZİ":"FİLM"}</span>
  <button class="favorite-toggle" data-fav="${m.id}" title="Listeme ekle">＋</button>
  <img src="${esc(m.poster||"https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=600")}" alt="${esc(m.title)}" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=600'"></div>
  <div class="movie-info"><h3 class="movie-title">${esc(m.title)}</h3><div class="movie-meta"><span>${esc(m.year||"")}</span><span>•</span><span>${esc(m.genre)}</span><span class="rating">★ ${m.rating||"—"}</span></div></div></article>`}
function renderGrid(selector, movies){$(selector).innerHTML=movies.length?movies.map(card).join(""):""}
async function loadMovies(){
  const params=new URLSearchParams();
  if($("#searchInput").value.trim())params.set("q",$("#searchInput").value.trim());
  if($("#genreFilter").value)params.set("genre",$("#genreFilter").value);
  if($("#typeFilter").value)params.set("type",$("#typeFilter").value);
  const {movies}=await api("/api/movies?"+params.toString());allMovies=movies;
  const featured=movies.filter(m=>m.featured);
  renderGrid("#featuredGrid",featured);
  renderGrid("#movieGrid",movies);
  renderGrid("#seriesGrid",movies.filter(m=>m.type==="series"));
  $("#emptyState").classList.toggle("hidden",movies.length>0);
  const hero=featured[0]||movies[0];
  if(hero){$("#heroPoster").style.backgroundImage=`url("${hero.backdrop||hero.poster}")`;$("#heroTrailer").onclick=()=>showMovie(hero.id,true)}
}
async function loadGenres(){
  const {genres}=await api("/api/genres");
  $("#genreFilter").innerHTML='<option value="">Tüm türler</option>'+genres.map(g=>`<option>${esc(g)}</option>`).join("");
}
async function refreshUser(){
  try{const r=await api("/api/auth/me");currentUser=r.user}catch{currentUser=null}
  $("#authButton").classList.toggle("hidden",!!currentUser);
  $("#profileButton").classList.toggle("hidden",!currentUser);
  $("#profileButton").textContent=currentUser?(currentUser.name[0]||"M").toUpperCase():"";
  $("#adminSection").classList.toggle("hidden",currentUser?.role!=="admin");
  $("#favorites").classList.toggle("hidden",!currentUser);
  $("#history").classList.toggle("hidden",!currentUser);
  if(currentUser){await loadFavorites();await loadHistory();if(currentUser.role==="admin")await loadAdmin()}
}
async function loadFavorites(){try{const {movies}=await api("/api/favorites");renderGrid("#favoritesGrid",movies)}catch{}}
async function loadHistory(){try{const {movies}=await api("/api/history");renderGrid("#historyGrid",movies)}catch{}}
async function showAuth(mode="login"){
  const register=mode==="register";
  openModal(`<h2>${register?"Hesap oluştur":"Tekrar hoş geldin"}</h2><p>${register?"CINEMAX dünyasına katıl.":"İzleme listene ve geçmişine ulaş."}</p>
  <form id="authForm" class="auth-form">${register?'<label class="form-label">Adın</label><input class="form-control" name="name" required maxlength="60" placeholder="Ad Soyad">':''}
  <label class="form-label">E-posta</label><input class="form-control" type="email" name="email" required placeholder="ornek@mail.com">
  <label class="form-label">Şifre</label><input class="form-control" type="password" name="password" required minlength="8" placeholder="En az 8 karakter">
  <button class="primary-btn" type="submit">${register?"Ücretsiz hesap oluştur":"Giriş yap"} ↗</button></form>
  <div class="switch-auth">${register?"Zaten hesabın var mı?":"Henüz hesabın yok mu?"} <button class="text-btn" id="switchAuth">${register?"Giriş yap":"Kayıt ol"}</button></div>`);
  $("#switchAuth").onclick=()=>showAuth(register?"login":"register");
  $("#authForm").onsubmit=async e=>{e.preventDefault();const form=Object.fromEntries(new FormData(e.target));
    try{await api(register?"/api/auth/register":"/api/auth/login",{method:"POST",body:JSON.stringify(form)});closeModal();await refreshUser();toast("Başarıyla giriş yaptın!")}
    catch(err){toast(err.message)}
  };
}
async function showMovie(id, trailerOnly=false){
  const {movie:m,comments}=await api("/api/movies/"+id);activeMovie=m;
  const video=m.video_url?`<video class="video-frame" controls preload="metadata" src="${esc(m.video_url)}"></video>`:
    `<div class="video-frame" style="display:grid;place-items:center;color:#9da6b5">Bu içerik için henüz video bağlantısı eklenmemiş.</div>`;
  const trailer=m.trailer_url?`<iframe class="video-frame" src="${esc(m.trailer_url)}" title="Fragman" allowfullscreen loading="lazy"></iframe>`:"";
  openModal(`<div class="detail-layout"><img class="detail-poster" src="${esc(m.poster)}" alt="${esc(m.title)}"><div><p class="section-overline">${m.type==="series"?"CINEMAX SERIES":"CINEMAX FILM"}</p><h2>${esc(m.title)}</h2><div class="detail-meta"><span>${m.year||""}</span><span>• ${esc(m.genre)}</span><span>• ${esc(m.duration)}</span><span class="rating">★ ${m.rating||"Yeni"}</span></div><p>${esc(m.synopsis)}</p><div class="detail-actions"><button class="primary-btn" id="playBtn">▷ İzle</button><button class="ghost-btn" id="saveBtn">＋ Listeme ekle</button></div></div></div>
  <div id="playerArea">${trailerOnly?trailer:""}</div>
  <div style="margin-top:24px"><h3 style="font:700 17px Outfit">Yorumlar ve puanlar</h3>
  ${currentUser?`<form id="commentForm" class="auth-form"><div class="form-row"><select class="form-control" name="rating"><option value="5">★★★★★ · 5</option><option value="4">★★★★ · 4</option><option value="3">★★★ · 3</option><option value="2">★★ · 2</option><option value="1">★ · 1</option></select><button class="primary-btn">Yorum gönder</button></div><textarea class="form-control" name="body" required minlength="2" maxlength="1000" placeholder="Bu içerik hakkında ne düşünüyorsun?"></textarea></form>`:`<p>Yorum yapmak için giriş yapmalısın.</p>`}
  <div id="commentsList">${comments.map(c=>`<div class="comment"><b>${esc(c.name)} <span class="rating"> · ${"★".repeat(c.rating)}</span></b><p>${esc(c.body)}</p></div>`).join("")||'<p>Henüz yorum yok. İlk yorumu sen yap!</p>'}</div></div>`);
  $("#playBtn").onclick=async()=>{if(!currentUser){showAuth();return}$("#playerArea").innerHTML=video;await api(`/api/history/${m.id}`,{method:"POST",body:JSON.stringify({progress:0})});loadHistory()};
  $("#saveBtn").onclick=async()=>{if(!currentUser){showAuth();return}try{await api(`/api/favorites/${m.id}`,{method:"POST"});toast("Listene eklendi.");loadFavorites()}catch(e){toast(e.message)}};
  if($("#commentForm"))$("#commentForm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));try{await api(`/api/movies/${m.id}/comments`,{method:"POST",body:JSON.stringify(f)});showMovie(m.id);toast("Yorumun yayınlandı.")}catch(err){toast(err.message)}};
}
async function loadAdmin(){
  const s=await api("/api/admin/stats");
  $("#adminStats").innerHTML=[["Üyeler",s.users],["Filmler",s.movies],["Diziler",s.series],["Yorumlar",s.comments]].map(x=>`<div class="stat"><strong>${x[1]}</strong><span>${x[0]}</span></div>`).join("");
  const {movies}=await api("/api/movies");
  $("#adminList").innerHTML=movies.map(m=>`<div class="admin-row"><span><b>${esc(m.title)}</b> · ${esc(m.genre)} · ${m.year||"—"}</span><span><button data-edit="${m.id}">Düzenle</button> <button data-delete="${m.id}">Sil</button></span></div>`).join("");
}
function movieForm(m={}){
  openModal(`<h2>${m.id?"İçeriği düzenle":"Yeni içerik ekle"}</h2><form id="movieForm" class="admin-form">
  <label class="form-label">Başlık</label><input class="form-control" name="title" required value="${esc(m.title||"")}">
  <label class="form-label">Açıklama</label><textarea class="form-control" name="synopsis">${esc(m.synopsis||"")}</textarea>
  <div class="form-row"><input class="form-control" name="year" type="number" placeholder="Yıl" value="${m.year||""}"><input class="form-control" name="genre" placeholder="Tür" value="${esc(m.genre||"Diğer")}"></div>
  <div class="form-row"><select class="form-control" name="type"><option value="movie" ${m.type!=="series"?"selected":""}>Film</option><option value="series" ${m.type==="series"?"selected":""}>Dizi</option></select><input class="form-control" name="duration" placeholder="Süre / bölüm" value="${esc(m.duration||"")}"></div>
  <label class="form-label">Poster görsel URL</label><input class="form-control" name="poster" value="${esc(m.poster||"")}" placeholder="https://...">
  <label class="form-label">Arka plan görsel URL</label><input class="form-control" name="backdrop" value="${esc(m.backdrop||"")}" placeholder="https://...">
  <label class="form-label">Video URL (yalnızca yayınlama hakkın olan içerik)</label><input class="form-control" name="video_url" value="${esc(m.video_url||"")}" placeholder="https://...">
  <label class="form-label">Fragman embed URL</label><input class="form-control" name="trailer_url" value="${esc(m.trailer_url||"")}" placeholder="https://www.youtube.com/embed/...">
  <label class="form-label"><input type="checkbox" name="featured" ${m.featured?"checked":""}> Öne çıkan yap</label>
  <button class="primary-btn">${m.id?"Değişiklikleri kaydet":"İçeriği oluştur"}</button></form>`);
  $("#movieForm").onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),data=Object.fromEntries(fd);data.featured=fd.has("featured");
    try{await api(m.id?`/api/movies/${m.id}`:"/api/movies",{method:m.id?"PUT":"POST",body:JSON.stringify(data)});closeModal();await loadMovies();await loadGenres();await loadAdmin();toast("İçerik kaydedildi.")}catch(err){toast(err.message)}
  };
}
document.addEventListener("click",async e=>{
  const close=e.target.closest("[data-close]");if(close){closeModal();return}
  const fav=e.target.closest("[data-fav]");if(fav){e.stopPropagation();if(!currentUser){showAuth();return}try{await api(`/api/favorites/${fav.dataset.fav}`,{method:"POST"});toast("Listene eklendi.");loadFavorites()}catch(err){toast(err.message)}return}
  const movie=e.target.closest(".movie-card");if(movie){showMovie(movie.dataset.id);return}
  const edit=e.target.closest("[data-edit]");if(edit){const m=allMovies.find(x=>x.id===Number(edit.dataset.edit))|| (await api("/api/movies/"+edit.dataset.edit)).movie;movieForm(m);return}
  const del=e.target.closest("[data-delete]");if(del){if(confirm("Bu içeriği silmek istediğine emin misin?")){try{await api("/api/movies/"+del.dataset.delete,{method:"DELETE"});await loadMovies();await loadAdmin();toast("İçerik silindi.")}catch(err){toast(err.message)}}}
});
$("#authButton").onclick=()=>showAuth("login");
$("#profileButton").onclick=async()=>{if(confirm("Oturumu kapatmak istiyor musun?")){await api("/api/auth/logout",{method:"POST"});await refreshUser();toast("Çıkış yapıldı.")}};
$("#searchInput").addEventListener("input",()=>{clearTimeout(window.searchTimer);window.searchTimer=setTimeout(loadMovies,250)});
$("#genreFilter").onchange=loadMovies;$("#typeFilter").onchange=loadMovies;
$("#heroExplore").onclick=()=>$("#all").scrollIntoView({behavior:"smooth"});
$("#addMovieBtn").onclick=()=>movieForm();
$("#seeAll").onclick=()=>$("#all").scrollIntoView({behavior:"smooth"});
$("#modal").addEventListener("click",e=>{if(e.target.classList.contains("modal-backdrop"))closeModal()});
(async()=>{try{await loadGenres();await loadMovies();await refreshUser()}catch(e){toast(e.message)}})();
