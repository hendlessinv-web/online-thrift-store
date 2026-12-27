// Online Thrift Store — faithful clone frontend
// Data: data/products.json + data/categories.json (from the live site's public WC Store API, 25 Dec 2026)
// Cart/wishlist: localStorage (demo only — the original uses server-side WooCommerce sessions)
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>'R '+Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/,/g,' ');
const q=new URLSearchParams(location.search);
let PRODUCTS=[],CATS=[];
const cart=()=>JSON.parse(localStorage.getItem('ots_cart')||'[]');
const saveCart=c=>{localStorage.setItem('ots_cart',JSON.stringify(c));renderBadge()};
const wish=()=>JSON.parse(localStorage.getItem('ots_wishlist')||'[]');
const saveWish=w=>localStorage.setItem('ots_wishlist',JSON.stringify(w));
const byId=id=>PRODUCTS.find(p=>p.id===Number(id));
function imgSrc(p,want=768){
  const im=(p.images||[])[0]; if(!im) return 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="100%" height="100%" fill="%23eee"/></svg>';
  const m=(im.srcset||'').match(new RegExp('([^\\s,]+)\\s+'+want+'w'));
  return m?m[1]:(im.thumbnail||im.src);
}
function imgAt(p,i,want=1064){const im=(p.images||[])[i]; if(!im) return imgSrc(p,want); const m=(im.srcset||'').match(new RegExp('([^\\s,]+)\\s+'+want+'w')); return m?m[1]:(im.src||im.thumbnail);}
function priceHtml(p){
  if(p.on_sale && p.regular_price>p.price) return `<span class="price"><del>${fmt(p.regular_price)}</del><ins>${fmt(p.price)}</ins></span>`;
  return `<span class="price">${fmt(p.price)}</span>`;
}
function toast(msg){let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';document.body.appendChild(t);}t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600);}
// Max units a client may take of one product: 0 out of stock, 1 for a single
// thrift piece (sold_individually / stock of 1), stock_qty if known, else 99.
function maxQty(p){
  if(!p||!p.in_stock) return 0;
  if(p.sold_individually) return 1;
  return (p.stock_qty!=null?Number(p.stock_qty):99);
}
function cartQtyOf(id){const i=cart().find(x=>x.id===Number(id));return i?i.qty:0;}
function refreshAddButtons(id){
  const p=byId(id); if(!p) return; const mx=maxQty(p),full=cartQtyOf(id)>=mx;
  $$(`[data-add="${p.id}"]`).forEach(b=>{
    if(b.classList.contains('add')){b.disabled=full;b.textContent=full?(mx<=1?'In cart — only 1 available':'In cart — max reached'):'Add to cart';}
    else{b.disabled=false;} // item-page ADD TO CART stays directly clickable (stock cap enforced in addToCart + server)
  });
}
function addToCart(id,qty=1){
  const p=byId(id); if(!p||!p.in_stock){toast('This item is out of stock');return;}
  const mx=maxQty(p),cur=cartQtyOf(id),want=Math.max(1,Number(qty)||1);
  if(cur>=mx){toast(mx<=1?`Only 1 available — "${p.name}" is already in your cart.`:`Only ${mx} available of "${p.name}" — already in your cart.`);return;}
  const add=Math.min(want,mx-cur),c=cart(),ex=c.find(i=>i.id===Number(id));
  if(ex) ex.qty+=add; else c.push({id:Number(id),qty:add});
  saveCart(c);
  toast(add<want?`Added ${add} — only ${mx} available of "${p.name}".`:`"${p.name}" added to your cart.`);
  refreshAddButtons(id);
}
function toggleWish(id,btn){
  let w=wish(),i=w.indexOf(Number(id));
  if(i>=0){w.splice(i,1);toast('Removed from wishlist');}else{w.push(Number(id));toast('Added to wishlist');}
  saveWish(w); if(btn) btn.classList.toggle('active',w.includes(Number(id)));
}
function cartCount(){return cart().reduce((a,i)=>a+i.qty,0)}
function renderBadge(){const b=$('#cart-badge');if(b){const n=cartCount();b.textContent=n;b.style.display=n?'grid':'none';}}
function cardHtml(p){
  const w=wish().includes(p.id);
  const mx=maxQty(p),full=mx>0&&cartQtyOf(p.id)>=mx;
  const add=p.in_stock?`<button class="add" data-add="${p.id}" onclick="addToCart(${p.id})" ${full?'disabled':''}>${full?(mx<=1?'In cart — only 1 available':'In cart — max reached'):'Add to cart'}</button>`:`<a class="add out" href="product.html?id=${p.id}">Read more</a>`;
  return `<article class="card">
    <button class="wish ${w?'active':''}" aria-label="Add to Wishlist" onclick="toggleWish(${p.id},this)">♥</button>
    ${p.on_sale?'<span class="sale">Sale!</span>':''}
    <a class="ph" href="product.html?id=${p.id}"><img loading="lazy" src="${imgSrc(p,768)}" alt="${esc(p.name)}">${p.in_stock?'':'<span class="oos">Out Of Stock</span>'}</a>
    <h3><a href="product.html?id=${p.id}">${esc(p.name)}</a></h3>
    ${priceHtml(p)}${add}</article>`;
}
function headerHtml(){
  return `<div class="wrap topbar"><div><div class="q">Questions? Call us:</div><div class="phone">074 377 2021</div></div><div></div><div></div></div>
  <div class="wrap head-main">
    <div></div>
    <a class="logo" href="index.html"><span class="small">ONLINE</span><span class="big">THRIFT STORE</span></a>
    <div class="head-icons">
      <button class="icon-btn search-btn" aria-label="Search" onclick="document.getElementById('searchbar').classList.toggle('open')">⌕</button>
      <a class="icon-btn login-link" aria-label="Log in or register" href="account.html">${(()=>{try{const u=JSON.parse(localStorage.getItem('ots_user')||'null');return u?esc(u.name||(u.email||'').split('@')[0]||'My Account'):'Log in / Register';}catch(e){return 'Log in / Register';}})()}</a>
      <a class="icon-btn" aria-label="Cart" href="cart.html">🛒<span class="badge" id="cart-badge" style="display:${cartCount()?'grid':'none'}">${cartCount()}</span></a>
    </div>
  </div>
  <div class="wrap searchbar" id="searchbar"><form action="shop.html"><input name="q" placeholder="Search products…" value="${esc(q.get('q')||'')}"><button class="btn" type="submit">Search</button></form></div>
  <nav class="main"><div class="wrap">
    <a href="index.html">HOME</a><a href="shop.html">SHOP</a><a href="shop.html?cat=sale">ON SALE</a><a href="info.html?page=about-us">ABOUT US</a><a href="info.html?page=faqs">FAQ’S</a><a href="info.html?page=contact">CONTACT</a><a href="account.html">MY ACCOUNT</a>
  </div></nav>`;
}
function footerHtml(){
  return `<footer class="site"><div class="wrap">
   <div class="cols">
    <div><h4>HOW TO SHOP</h4><p>New to online shopping?<br>(It's super easy, we promise)</p><a href="info.html?page=how-to-shop">HOW TO SHOP</a><p style="margin-top:14px">+27 74 377 2021<br>THETHRIFTGIV001@GMAIL.COM</p></div>
    <div><h4>NAVIGATE</h4><a href="index.html">HOME</a><a href="shop.html">SHOP</a><a href="info.html?page=contact">CONTACT</a><a href="info.html?page=about-us">ABOUT US</a></div>
    <div><h4>INFORMATION</h4><a href="info.html?page=faqs">FAQ’S</a><a href="info.html?page=size-guide">SIZE GUIDE</a><a href="info.html?page=how-to-shop">HOW TO SHOP</a><a href="info.html?page=refund-policy">REFUND POLICY</a><a href="info.html?page=privacy-policy">PRIVACY POLICY</a><a href="info.html?page=terms-of-service">TERMS OF SERVICE</a><a href="info.html?page=shipping-policy">SHIPPING POLICY</a></div>
    <div><h4>SOCIALISE</h4><a href="https://www.facebook.com/thrift.stor.37" target="_blank" rel="noopener">FACEBOOK</a><a href="#" onclick="return false">INSTAGRAM</a><a href="#" onclick="return false">TWITTER</a><a href="#" onclick="return false">YOU TUBE</a></div>
   </div>
   <div class="bottom"><span>© Copyright 2026 – Online Thrift Store – All rights reserved</span><span>Clone rebuilt from reverse-engineering report · Powered by Nexsus Business Solutions (original site)</span></div>
  </div></footer>
  <a class="wa-float" href="https://wa.me/27743772021" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">✆</a>`;
}
async function loadData(){
  const h=$('#site-header'),f=$('#site-footer');
  if(h)h.innerHTML=headerHtml(); if(f)f.innerHTML=footerHtml();
  try{
    // Prefer the backend API (admin edits apply live); fall back to the static snapshot (file:// use)
    const [p,c]=await Promise.all([fetch('/api/products').then(r=>r.ok?r.json():Promise.reject()),fetch('/api/categories').then(r=>r.ok?r.json():Promise.reject())]);
    PRODUCTS=p; CATS=c;
  }catch(e){
    try{
      const [p,c]=await Promise.all([fetch('data/products.json').then(r=>r.json()),fetch('data/categories.json').then(r=>r.json())]);
      PRODUCTS=p; CATS=c;
    }catch(e2){console.error(e2);}
  }
  renderBadge();
}
// Exact homepage curation observed on the original site (25 Dec 2026 snapshot)
const NEW_ARRIVALS=['Louis Vuitton Mini Soft Trunk','Louis Vuitton Monogram Alma Small Handbag','Louis Vuitton Monogram Twice Crossbody Bag','Fendi Zucca Canvas Boston Bag','Christian Dior Dior Addict Flap Bag','Versace Gianni Leather Top Handle Bag','Louis Vuitton Passy Handbag','Christian Dior Blue Oblique Saddle Pouch','Saint Laurent Cassandra Chain Bag','Christian Dior Camouflage Saddle Bag','Gucci GG Marmont Chain Bag','Gucci GG Marmont Shoulder Bag'];
const BESTSELLERS=['Louis Vuitton Alma Red Monogram Vernis Leather','Gucci GG Canvas Belt Bag','EENDI BAG','Gucci Bucket Hat','Lv shoe','Louis Vuitton Bag','Christian Dior Bag','Louis Vuitton leather bag','Prada Dark Blue Athletic Jogger Pants','Chanel White sneakers','Christian Dior Hot Pink Lady Bag','Fendi Scarf'];
const normName=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
const byNames=names=>names.map(n=>PRODUCTS.find(p=>normName(p.name)===normName(n))).filter(Boolean);
/* ---- Brand search (tokenized, weighted, fuzzy + synonyms — adapted from
   GitHub godmode "search" skill for a <1k-doc catalogue: title weighted 3x,
   categories 1x, fuzziness AUTO, prefix>=2 for fuzzy, sanitize by tokenizing) ---- */
const BRANDS=['Louis Vuitton','Christian Dior','Saint Laurent','Michael Kors','Gucci','Fendi','Chanel','Versace','Prada','Burberry','Balenciaga','Celine','Coach','Moschino','Dior','YSL','LV'];
const ALIAS_GROUPS=[['lv','louis','vuitton'],['ysl','saint','laurent'],['fendi','eendi'],['versace','vercase'],['mk','michael','kors'],['dior','christian']];
const tokenize=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(Boolean);
function lev(a,b){const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 99;const d=Array.from({length:m+1},()=>Array(n+1).fill(0));for(let i=0;i<=m;i++)d[i][0]=i;for(let j=0;j<=n;j++)d[0][j]=j;for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n];}
function tokenMatches(q,t){
  if(q===t)return 3;
  for(const g of ALIAS_GROUPS)if(g.includes(q)&&g.includes(t))return 2.5;
  if(q.length>=3&&t.length>=3&&q[0]===t[0]){const dist=lev(q,t),allow=q.length>=6?2:1;if(dist<=allow)return 1.5;} // fuzzy AUTO, same initial (prefix>=1 char guard)
  if(q.length>=3&&t.startsWith(q))return 1;
  return 0;
}
function brandOf(p){const n=' '+normName(p.name).replace(/[^a-z0-9 ]/g,' ')+' ';for(const b of BRANDS){const bn=normName(b);if(bn==='lv'){if(/ louis vuitton | lv /.test(n))return 'Louis Vuitton';}else if(n.includes(' '+bn+' ')||n.startsWith(' '+bn+' '))return b==='Dior'?'Christian Dior':b;}return null;}
function searchScore(p,qtokens){
  if(!qtokens.length)return 0;
  const title=tokenize(p.name),cats=(p.categories||[]).flatMap(c=>tokenize(c.name+' '+(c.slug||'')));
  let score=0;
  for(const q of qtokens){
    let best=0;
    for(const t of title){const s=tokenMatches(q,t);if(s)best=Math.max(best,s*3);}
    for(const t of cats){const s=tokenMatches(q,t);if(s)best=Math.max(best,s*1);}
    if(!best)return -1; // every query token must match (AND semantics)
    score+=best;
  }
  return score;
}
function initHome(){
  const withImg=PRODUCTS.filter(p=>(p.images||[]).length);
  const hero=byNames(NEW_ARRIVALS)[0]||withImg[0];
  if(hero&&$('#hero-img')){$('#hero-img').src=imgAt(hero,0,1200);}
  const news=byNames(NEW_ARRIVALS).length>=6?byNames(NEW_ARRIVALS):withImg.slice(0,12);
  $('#new-arrivals').innerHTML=news.map(cardHtml).join('');
  const best=byNames(BESTSELLERS);
  $('#bestsellers').innerHTML=(best.length>=6?best:[...PRODUCTS.filter(p=>p.on_sale),...PRODUCTS.filter(p=>!p.on_sale)].slice(0,12)).map(cardHtml).join('');
  const tiles=[$('#tile1'),$('#tile2'),$('#tile3')];
  ['bags','accessories','clothing'].forEach((slug,i)=>{
    const ex=PRODUCTS.find(p=>p.categories.some(c=>c.slug===slug)&&p.images.length);
    if(ex&&tiles[i]) tiles[i].src=imgSrc(ex,768);
  });
  const b1=PRODUCTS.find(p=>p.categories.some(c=>c.slug==='bags')&&p.images.length);
  const b2=PRODUCTS.find(p=>p.categories.some(c=>c.slug==='shoes')&&p.images.length);
  if(b1)$('#banner1').src=imgSrc(b1,768); if(b2)$('#banner2').src=imgSrc(b2,768);
}
function initShop(){
  const side=$('#cat-list'),sel=$('#cat-select');
  const counts={}; PRODUCTS.forEach(p=>p.categories.forEach(c=>counts[c.slug]=(counts[c.slug]||0)+1));
  side.innerHTML=CATS.map(c=>`<label class="cat"><span><input type="radio" name="cat" value="${esc(c.slug)}"> ${esc(c.name)}</span><span class="count">${c.count??counts[c.slug]??0}</span></label>`).join('');
  if(sel) sel.innerHTML='<option value="">Select a category</option>'+CATS.map(c=>`<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('');
  const params=new URLSearchParams(location.search);
  let cat=params.get('cat')||''; if(cat==='sale') cat='__sale';
  let query=(params.get('q')||''), sort=params.get('sort')||'', page=Number(params.get('page')||1), per=48;
  // BUGFIX: prefill the toolbar search from the URL (?q= from the header search box) before apply() reads it
  const qInput=$('#shop-q'); if(qInput&&query)qInput.value=query;
  const radio=$(`input[name=cat][value="${cat}"]`); if(radio)radio.checked=true; if(sel&&cat&&cat!=='__sale')sel.value=cat;
  // Brand facet (counts, click to search that brand)
  const brandCounts={}; PRODUCTS.forEach(p=>{const b=brandOf(p);if(b)brandCounts[b]=(brandCounts[b]||0)+1;});
  const facet=$('#brand-list');
  if(facet)facet.innerHTML=Object.entries(brandCounts).sort((a,b)=>b[1]-a[1]).map(([b,n])=>`<button type="button" class="brand-chip" data-brand="${esc(b)}">${esc(b)} <span>(${n})</span></button>`).join('');
  $$('.brand-chip').forEach(ch=>ch.addEventListener('click',()=>{const inp=$('#shop-q');inp.value=ch.dataset.brand;page=1;apply();inp.focus();}));
  function apply(){
    cat=($('input[name=cat]:checked')||{}).value||''; if(sel&&document.activeElement===sel) {}
    query=$('#shop-q')?.value||''; sort=$('#sort')?.value||'';
    const qtokens=tokenize(query);
    let list=PRODUCTS.map(p=>({p,s:searchScore(p,qtokens)})).filter(x=>x.s>=0&&(!cat||(cat==='__sale'?x.p.on_sale:x.p.categories.some(c=>c.slug===cat)))).map(x=>x.p);
    if(sort==='low')list.sort((a,b)=>a.price-b.price); else if(sort==='high')list.sort((a,b)=>b.price-a.price);
    else if(sort==='name')list.sort((a,b)=>a.name.localeCompare(b.name));
    else if(qtokens.length){const sc=new Map(list.map(p=>[p.id,searchScore(p,qtokens)]));list.sort((a,b)=>sc.get(b.id)-sc.get(a.id));} // relevance: brand/title matches first
    const pages=Math.max(1,Math.ceil(list.length/per)); page=Math.min(page,pages);
    const slice=list.slice((page-1)*per,page*per);
    $('#shop-count').textContent=`${list.length} products`;
    $('#shop-grid').innerHTML=slice.length?slice.map(cardHtml).join(''):`<p class="empty" style="grid-column:1/-1">No products found for “${esc(query)}”.<br>Try a brand — e.g. <a href="shop.html?q=Gucci" style="color:var(--rose-d)">Gucci</a>, <a href="shop.html?q=Louis+Vuitton" style="color:var(--rose-d)">Louis Vuitton</a>, <a href="shop.html?q=Fendi" style="color:var(--rose-d)">Fendi</a>, <a href="shop.html?q=Dior" style="color:var(--rose-d)">Dior</a> — or clear the search.</p>`;
    $('#pager').innerHTML=Array.from({length:pages},(_,i)=>`<button class="${i+1===page?'on':''}" onclick="goPage(${i+1})">${i+1}</button>`).join('');
    if(sel&&cat&&cat!=='__sale')sel.value=cat;
  }
  window.goPage=n=>{page=n;apply();window.scrollTo({top:0,behavior:'smooth'});};
  side.addEventListener('change',()=>{page=1;cat=($('input[name=cat]:checked')||{}).value||'';apply();});
  if(sel)sel.addEventListener('change',()=>{page=1;cat=sel.value;const r=$(`input[name=cat][value="${cat}"]`);if(r)r.checked=true;apply();});
  $('#shop-q')?.addEventListener('input',()=>{page=1;apply();});
  $('#sort')?.addEventListener('change',()=>{page=1;apply();});
  apply();
}
function initProduct(){
  const p=byId(q.get('id'))||PRODUCTS.find(x=>x.permalink&&x.permalink.includes((q.get('id')||'')));
  if(!p){$('#product-wrap').innerHTML='<div class="empty">Product not found. <a href="shop.html">Return to shop</a></div>';return;}
  document.title=`${p.name} – Online Thrift Store`;
  const cat=p.categories[0];
  $('#product-wrap').innerHTML=`
   <div class="prod-layout">
    <div><div class="gallery-main"><img id="main-img" src="${imgAt(p,0,1064)}" alt="${esc(p.name)}"></div>
    <div class="thumbs">${(p.images||[]).slice(0,8).map((im,i)=>`<img class="${i===0?'on':''}" src="${imgSrc({...p,images:[im]},225)}" data-i="${i}" alt="">`).join('')}</div></div>
    <div class="prod-info">
      <div class="crumbs"><a href="index.html">Home</a> / ${cat?`<a href="shop.html?cat=${esc(cat.slug)}">${esc(cat.name)}</a> / `:''}${esc(p.name)}</div>
      <h1>${esc(p.name)}</h1>${priceHtml(p)}
      <p style="line-height:1.7;color:#444">${esc(p.short_description||p.description||'')}</p>
      <p class="stock ${p.in_stock?'':'out'}">${!p.in_stock?'Out of stock':(maxQty(p)<=1?'Only 1 available — one-of-a-kind thrift piece':(p.stock_qty!=null?`${p.stock_qty} in stock`:'In stock'))}</p>
      <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px">
        <span class="qty"><button id="qty-minus" onclick="stepQty(-1)">−</button><input id="qty" value="1" max="${maxQty(p)}" inputmode="numeric"><button id="qty-plus" onclick="stepQty(1)" ${maxQty(p)<=1?'disabled':''}>+</button></span>
        <button class="btn" data-add="${p.id}" onclick="buyNow(${p.id})">${p.in_stock?'ADD TO CART':'Notify / Read more'}</button>
        <button class="btn light" onclick="toggleWish(${p.id},this)">♡ Wishlist</button>
      </div>
      <div class="meta">Categories: ${p.categories.map(c=>`<a href="shop.html?cat=${esc(c.slug)}">${esc(c.name)}</a>`).join(', ')}<br>
      SKU: OTS-${p.id} · Currency: ZAR (R)<br><span style="color:#999">Only logged in customers who have purchased this product may leave a review.</span></div>
      <h3 style="margin-top:28px">Description</h3><p style="line-height:1.7;color:#444">${esc(p.description&&p.description.length>20?p.description:(p.short_description||''))||'—'}</p>
      ${p.categories.length?`<p class="meta">Category: ${esc(p.categories.map(c=>c.name).join(', '))}</p>`:''}
    </div></div>
    <section class="block wrap" style="padding-bottom:50px"><div class="sec-head"><h2>RELATED PRODUCTS</h2></div>
    <div class="grid">${PRODUCTS.filter(x=>x.id!==p.id&&x.categories.some(c=>p.categories.some(pc=>pc.slug===c.slug))).slice(0,4).map(cardHtml).join('')}</div></section>`;
  const mx=maxQty(p);
  window.stepQty=d=>{const i=$('#qty');let v=Math.min(mx,Math.max(1,(Number(i.value)||1)+d));i.value=v;const plus=$('#qty-plus'),minus=$('#qty-minus');if(plus)plus.disabled=v>=mx;if(minus)minus.disabled=v<=1;};
  $('#qty')?.addEventListener('change',e=>{let v=Math.min(mx,Math.max(1,Number(e.target.value)||1));e.target.value=v;const plus=$('#qty-plus');if(plus)plus.disabled=v>=mx;});
  refreshAddButtons(p.id);
  window.buyNow=id=>{if(!p.in_stock){toast('This item is out of stock');return;}addToCart(id,Number($('#qty').value)||1);};
  $$('.thumbs img').forEach(t=>t.addEventListener('click',()=>{$('#main-img').src=imgAt(p,Number(t.dataset.i),1064);$$('.thumbs img').forEach(x=>x.classList.toggle('on',x===t));}));
}
function cartLines(){return cart().map(i=>({...i,p:byId(i.id)})).filter(i=>i.p)}
function totals(){
  const lines=cartLines(), sub=lines.reduce((a,i)=>a+i.p.price*i.qty,0);
  const shipMethod=localStorage.getItem('ots_ship')||'flat';
  const ship=!lines.length?0:(shipMethod==='pickup'?0:100);
  return {lines,sub,ship,total:sub+ship,shipMethod};
}
function initCart(){
  const render=()=>{
    const {lines,sub,ship,total,shipMethod}=totals();
    if(!lines.length){$('#cart-wrap').innerHTML=`<div class="empty">Your cart is currently empty.<br><br><a class="btn" href="shop.html">RETURN TO SHOP</a></div>`;return;}
    $('#cart-wrap').innerHTML=`<div class="two"><div><table class="cart"><tr><th></th><th>Product</th><th>Price</th><th>Quantity</th><th>Subtotal</th><th></th></tr>
    ${lines.map(i=>`<tr><td><img src="${imgSrc(i.p,225)}" alt=""></td><td><a href="product.html?id=${i.p.id}">${esc(i.p.name)}</a></td><td>${fmt(i.p.price)}</td>
    <td><span class="qty"><button onclick="chQty(${i.p.id},-1)">−</button><input value="${i.qty}" max="${maxQty(i.p)}" onchange="setQty(${i.p.id},this.value)"><button onclick="chQty(${i.p.id},1)" ${i.qty>=maxQty(i.p)?'disabled':''}>+</button></span>${maxQty(i.p)<=1?'<div style="font-size:11px;color:#888;margin-top:4px">Only 1 available</div>':''}</td>
    <td>${fmt(i.p.price*i.qty)}</td><td><button class="icon-btn" onclick="removeItem(${i.p.id})" aria-label="Remove">✕</button></td></tr>`).join('')}
    </table>
    <div class="panel" style="margin-top:18px"><h3>Shipping</h3>
      <label><input type="radio" name="shipm" value="flat" ${shipMethod==='flat'?'checked':''} onchange="setShip('flat')"> Flat Rate — ${fmt(100)}</label><br>
      <label><input type="radio" name="shipm" value="pickup" ${shipMethod==='pickup'?'checked':''} onchange="setShip('pickup')"> Local pickup — Free</label>
      <p style="color:#777;font-size:13px">Shipping options will be updated during checkout.</p></div></div>
    <div class="panel"><h3>Cart totals</h3><div class="totrow"><span>Subtotal</span><span>${fmt(sub)}</span></div><div class="totrow"><span>Shipping</span><span>${ship?fmt(ship):'—'}</span></div><div class="totrow grand"><span>Total</span><span>${fmt(total)}</span></div>
    <a class="btn rose" style="display:block;text-align:center;margin-top:16px" href="checkout.html">PROCEED TO CHECKOUT</a></div></div>`;
  };
  window.chQty=(id,d)=>{const c=cart(),i=c.find(x=>x.id===id),p=byId(id);if(i){const mx=p?maxQty(p):99;i.qty=Math.min(mx,i.qty+d);if(i.qty<1)c.splice(c.indexOf(i),1);}saveCart(c);render();};
  window.setQty=(id,v)=>{const c=cart(),i=c.find(x=>x.id===id),p=byId(id);if(i){const mx=p?maxQty(p):99;i.qty=Math.min(mx,Math.max(1,Number(v)||1));}saveCart(c);render();};
  window.removeItem=id=>{saveCart(cart().filter(x=>x.id!==id));toast('Item removed');render();};
  window.setShip=m=>{localStorage.setItem('ots_ship',m);render();};
  render();
}
function initCheckout(){
  const {lines,sub,ship,total,shipMethod}=totals();
  if(q.get('done')){
    const o=JSON.parse(localStorage.getItem('ots_last_order')||'null');
    if(o){$('#checkout-wrap').innerHTML=`<div class="prose" style="max-width:760px;margin:0 auto"><div class="notice" style="margin:24px 0">Thank you. Your order has been received. (Saved to this store's backend — no payment was taken.)</div>
    <h2>Order ${esc(o.id)}</h2><p><b>Payment method:</b> Direct bank transfer</p>
    <p>Make your payment directly into our bank account. Please use your Order ID <b>${esc(o.id)}</b> as the payment reference. Your order will not be shipped until the funds have cleared. Kindly send proof of payment to <b>thethriftgiv001@gmail.com</b> or WhatsApp <b>074 377 2021</b>.</p>
    <p><b>Total: ${fmt(o.total)}</b></p><a class="btn" href="shop.html">CONTINUE SHOPPING</a></div>`;return;}
  }
  if(!lines.length){$('#checkout-wrap').innerHTML=`<div class="empty">Your cart is currently empty.<br><br><a class="btn" href="shop.html">RETURN TO SHOP</a></div>`;return;}
  $('#order-summary').innerHTML=lines.map(i=>`<div class="totrow"><span>${esc(i.p.name)} × ${i.qty}</span><span>${fmt(i.p.price*i.qty)}</span></div>`).join('')
    +`<div class="totrow"><span>Subtotal</span><span>${fmt(sub)}</span></div><div class="totrow"><span>Shipping</span><span>${ship?fmt(ship):'Local pickup'}</span></div><div class="totrow grand"><span>Total</span><span>${fmt(total)}</span></div>`;
  $('#ship-total-note').textContent=ship?'Shipping: Flat Rate '+fmt(ship):'Shipping: Local pickup';
  $('#co-form').addEventListener('submit',async e=>{
    e.preventDefault();
    const cust=Object.fromEntries(new FormData(e.target));
    delete cust['woocommerce-process-checkout-nonce'];
    let order=null,serverError=null;
    try{
      // Real backend: server recomputes totals from DB prices and stores the order
      const r=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customer:cust,items:lines.map(i=>({id:i.p.id,qty:i.qty})),shipping_method:shipMethod,payment_method:'bacs'})});
      const d=await r.json();
      if(!r.ok) serverError=d.error||('Order failed ('+r.status+')');
      else order={id:d.id,total:d.total,subtotal:d.subtotal,shipping:d.shipping,status:d.status};
    }catch(err){
      // Fallback (static-only hosting): keep the demo-local order behaviour
      order={...cust,items:lines.map(i=>({id:i.p.id,name:i.p.name,qty:i.qty,price:i.p.price})),sub,ship,total,shipMethod,id:'OTS-'+Math.floor(100000+Math.random()*900000),at:new Date().toISOString()};
      const orders=JSON.parse(localStorage.getItem('ots_orders')||'[]');orders.push(order);localStorage.setItem('ots_orders',JSON.stringify(orders));
    }
    if(serverError){toast(serverError);return;} // backend rejected (e.g. qty over stock limit) — do not fall back
    localStorage.setItem('ots_last_order',JSON.stringify(order));saveCart([]);
    location.href='checkout.html?done=1';
  });
  if(q.get('done')){
    const o=JSON.parse(localStorage.getItem('ots_last_order')||'null');
    if(o){$('#checkout-wrap').innerHTML=`<div class="prose" style="max-width:760px;margin:0 auto"><div class="notice" style="margin:24px 0">Thank you. Your order has been received. (Saved to this store's backend — no payment was taken.)</div>
    <h2>Order ${esc(o.id)}</h2><p><b>Payment method:</b> Direct bank transfer</p>
    <p>Make your payment directly into our bank account. Please use your Order ID <b>${esc(o.id)}</b> as the payment reference. Your order will not be shipped until the funds have cleared. Kindly send proof of payment to <b>thethriftgiv001@gmail.com</b> or WhatsApp <b>074 377 2021</b>.</p>
    <p><b>Total: ${fmt(o.total)}</b></p><a class="btn" href="shop.html">CONTINUE SHOPPING</a></div>`;}
  }
}
function initWishlist(){
  const w=wish().map(byId).filter(Boolean);
  $('#wish-grid').innerHTML=w.length?w.map(cardHtml).join(''):'<p class="empty" style="grid-column:1/-1">Your wishlist is empty.</p>';
}
function initInfo(){
  const PAGES={
    'contact':['Contact','<p>074 377 2021 — Monday to Friday from 9am to 3pm. South African local time</p><p>thethriftgiv001@gmail.com</p><p>Boksburg, Ekurhuleni, Gauteng — correspondence address. Please call prior to your visit.</p><form class="fields" onsubmit="event.preventDefault();this.innerHTML=\'<p>Thank you — your message was noted (demo clone, nothing was sent).</p>\'"><label class="req">Name</label><input required name="name"><label class="req">Email</label><input required type="email" name="email"><label>Message</label><textarea required rows="5"></textarea><br><button class="btn">SEND MESSAGE</button></form>'],
    'about-us':['About Us','<p>Online Thrift Store is a South African fashion store selling thrifted bags, clothing, shoes and accessories — stylish pieces at thrift prices. Items are fairly used unless stated otherwise; ask us on WhatsApp (074 377 2021) about condition before buying.</p>'],
    'faqs':['FAQ’S',`<div class="faq-acc">
<details><summary>1) How long does Shipping take?</summary><div class="faq-body">
<p>We usually take 3-5 days to package and dispatch orders. Courier collects Monday to Friday and you should receive your orders within 2-7 working days depending on where you are based.</p>
<p>Please note that we try our best to ensure that you receive your packages timely, however we have no control over the efficiency of courier, nor can we advise a specific time or day to deliver. We usually provide guidelines to how long a package may take (see below) but we cannot guarantee that your package will arrive in the estimated time. So, it’s usually best to plan your purchases with a few days extra in mind. Especially if you do not live in a main city.</p>
<p>Johannesburg: 1-3 days<br>Durban: 1-3 days<br>Cape Town, East London and Port Elizabeth: 2-5 days<br>Outlying areas, Small Town areas may take around 7 working days. (if you are in a remote area it can be up to 14 working days).</p>
<p>Unfortunately, we do not deliver to P.O. Boxes, farms and rural areas. All shipping is Door-to-Door shipping, if you are not home to sign for the package, you are most welcome to provide a work or alternate address. Just drop us an email at your earliest convenience and we can arrange accordingly, however please notify us before we dispatch your package.</p>
</div></details>
<details><summary>2) I have made a purchase, can I exchange or return the product?</summary><div class="faq-body">
<p><b>Refund &amp; Exchange Policy</b></p>
<p>All purchases are final sale. We do not offer refunds once an order has been completed.</p>
<p>However, customers may request one exchange within 7 working days of receiving their item, provided the item is returned in the same condition in which it was received, unused, undamaged, and with all original accessories or packaging included.</p>
<p><b>Exchange Conditions</b></p>
<ul><li>Only one exchange per purchase is permitted.</li><li>Exchange requests must be made within 7 working days of delivery.</li><li>The replacement item must be of the same or higher value. Any price difference must be paid before the exchange is completed.</li><li>Items that have been worn, damaged, altered, or misused may not qualify for an exchange.</li><li>Customers are responsible for return delivery costs unless the item received was incorrect or materially different from the listing.</li><li>All items are quality, fairly used thrift pieces, so normal signs of previous use are not considered defects.</li></ul>
<p>By completing a purchase, the customer confirms that they have read and accepted this No Refund &amp; Exchange Policy.</p>
</div></details>
<details><summary>3) Can I pick up?</summary><div class="faq-body"><p>Unfortunately we are unavailable for pick up, we are online based only.</p></div></details>
<details><summary>4) Can I pay cash?</summary><div class="faq-body"><p>Yes, but when paying by cash please add 5% of the total value to cover bank cash deposit charges</p></div></details>
<details><summary>5) Can I view your items/ Can I bring over my material to match?</summary><div class="faq-body"><p>Unfortunately not</p></div></details>
<details><summary>6) Do you offer advice or suggestions on products?</summary><div class="faq-body"><p>We may offer suggestions and advise upon questions regarding our products however, <strong>The final decision is ultimately up to you</strong>. We cannot be held liable if colours do not match or suit to your liking.</p></div></details>
<details><summary>7) How does packaging/boxing work?</summary><div class="faq-body"><p>All scarves ordered are boxed in the courier packaging boxes</p></div></details>
<details><summary>8) Do you have this colour in black?</summary><div class="faq-body"><p>Whatever color you find online is what you get</p></div></details>
</div>
<h2 style="margin-top:44px">TERMS AND CONDITIONS</h2>
<p>You can have a look at our full terms and conditions under the page “Terms of Service”. This website allows buyers to shop online and have them delivered nationally in South Africa. All those who confirm and place an order are bound by the terms and conditions. Once purchased, you acknowledge that you have read, accepted and agreed to be bound by these T’s&amp;C’s. Should there be any clause or information that you do not understand or fully aware of, the responsibility is on you to ask Online Thrift Store to please explain the relevant clause or information to you before you accept the T’s &amp;C’s before buying from the website.</p>`],
    'how-to-shop':['How To Shop','<p>Browser the shop, add pieces you love to your cart, then place your order at checkout. Pay by direct bank transfer with your Order ID as the reference and WhatsApp/email your proof of payment — we ship once funds clear.</p>'],
    'shipping-policy':['Shipping Policy','<p>Flat Rate: R100. Local pickup available (Boksburg, Ekurhuleni) — please call 074 377 2021 prior to your visit. Shipping options are confirmed at checkout from your address.</p>'],
    'refund-policy':['Refund Policy','<p>Because each thrift item is one-of-a-kind, please check descriptions and ask us about condition first. If something is materially different from its description, contact us within 7 days to arrange a return/refund discussion.</p>'],
    'privacy-policy':['Privacy Policy','<p>Your data is used only to process orders, support your experience on this website, and (if you subscribe) send exclusive offers by email. We do not sell personal data.</p>'],
    'terms-of-service':['Terms of Service','<p>By ordering you agree that payment is by direct bank transfer using your Order ID as reference, goods ship once funds clear, and proof of payment must be sent to thethriftgiv001@gmail.com or WhatsApp 074 377 2021.</p>'],
    'size-guide':['Size Guide','<p>Please check each product description for sizes/measurements. Still unsure? WhatsApp us on 074 377 2021 and we will measure the item for you.</p>']
  };
  const [title,body]=PAGES[q.get('page')]||PAGES['about-us'];
  document.title=`${title} – Online Thrift Store`;
  $('#info-title').textContent=title; const crumb=document.querySelector('.crumbs #info-title'); if(crumb)crumb.textContent=title; const h2=$('#info-title-2'); if(h2)h2.textContent=title; $('#info-body').innerHTML=body;
}
function initAccount(){
  const user=JSON.parse(localStorage.getItem('ots_user')||'null');
  const box=$('#account-box');
  if(user){box.innerHTML=`<h2>Hello, ${esc(user.name||user.email)}</h2><p>Signed in (demo clone — customer accounts are stored in this browser only).</p><p><a href="wishlist.html">My wishlist</a> · <a href="cart.html">My cart</a></p><button class="btn light" onclick="localStorage.removeItem('ots_user');location.reload()">LOG OUT</button>`;return;}
  // Browser-local customer accounts (demo). Passwords stored as a salted hash (email as salt) — never plain text.
  const accounts=()=>JSON.parse(localStorage.getItem('ots_accounts')||'[]');
  const saveAccounts=a=>localStorage.setItem('ots_accounts',JSON.stringify(a));
  const hashPass=(email,pw)=>{const s=(email||'').toLowerCase().trim()+'::'+pw;let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return 'h'+h.toString(36);};
  const passField=(id,attrs='',req=true)=>`<span class="pass-wrap"><input ${req?'required':''} type="password" id="${id}" ${attrs} autocomplete="off"><button type="button" class="pass-toggle" onclick="togglePass('${id}',this)" aria-label="Show password" aria-pressed="false">Show</button></span>`;
  // Password policy: 8+ chars, upper + lower case, a number, and a symbol (register/reset only; login unchanged)
  const PASS_RULES=[[/.{8,}/,'At least 8 characters'],[/[A-Z]/,'One uppercase letter'],[/[a-z]/,'One lowercase letter'],[/\d/,'One number'],[/[^A-Za-z0-9]/,'One symbol (!@#$%^&*)']];
  const passErrors=pw=>PASS_RULES.filter(([re])=>!re.test(pw)).map(([,label])=>label);
  const passChecklist=id=>`<ul class="pass-rules" id="${id}">${PASS_RULES.map(([,label],i)=>`<li data-rule="${i}">✗ ${label}</li>`).join('')}</ul>`;
  window.updatePassChecklist=(inputId,listId)=>{const inp=document.getElementById(inputId),list=document.getElementById(listId);if(!inp||!list)return;const pw=inp.value;[...list.children].forEach((li,i)=>{const ok=PASS_RULES[i][0].test(pw);li.className=ok?'ok':'';li.textContent=(ok?'✓ ':'✗ ')+PASS_RULES[i][1];});};
  window.togglePass=(id,btn)=>{const inp=document.getElementById(id);if(!inp)return;const show=inp.type==='password';inp.type=show?'text':'password';btn.textContent=show?'Hide':'Show';btn.setAttribute('aria-label',show?'Hide password':'Show password');btn.setAttribute('aria-pressed',String(show));inp.focus();};
  box.innerHTML=`<div class="two" style="padding:0">
  <form class="panel fields" onsubmit="login(event)"><h3>LOGIN</h3>
    <label class="req">Email</label><input required type="email" id="li-email" autocomplete="email">
    <label class="req">Password</label>${passField('li-pass','autocomplete="current-password"')}
    <div id="li-msg" class="form-msg" role="alert"></div>
    <button class="btn" style="margin-top:14px">LOG IN</button>
    <div style="margin-top:12px"><button type="button" class="link-btn" onclick="toggleForgot()">Forgot your password?</button></div>
    <div id="forgot-box" style="display:none;border-top:1px solid var(--line);margin-top:14px;padding-top:8px">
      <b style="font-size:14px">Reset your password</b>
      <label class="req">Account email</label><input type="email" id="fp-email" placeholder="you@example.com">
      <div id="fp-step1"><button type="button" class="btn light" style="margin-top:10px;padding:9px 16px" onclick="forgotStep1()">CONTINUE</button></div>
      <div id="fp-step2" style="display:none">
        <label class="req">New password</label>${passField('fp-new','oninput="updatePassChecklist(\'fp-new\',\'fp-rules\')"',false)}${passChecklist('fp-rules')}
        <label class="req">Confirm new password</label>${passField('fp-confirm','',false)}
        <button type="button" class="btn rose" style="margin-top:10px;padding:9px 16px" onclick="forgotStep2()">SET NEW PASSWORD</button>
      </div>
      <div id="fp-msg" class="form-msg" role="alert"></div>
      <p style="font-size:12px;color:#888">Demo reset: this changes the password stored in this browser only — no email is sent (the clone has no mail server).</p>
    </div>
  </form>
  <form class="panel fields" onsubmit="register(event)"><h3>REGISTER</h3>
    <label>First name</label><input id="rg-name">
    <label class="req">Email</label><input required type="email" id="rg-email" autocomplete="email">
    <label class="req">Password</label>${passField('rg-pass','oninput="updatePassChecklist(\'rg-pass\',\'rg-rules\')" autocomplete="new-password"')}${passChecklist('rg-rules')}
    <div id="rg-msg" class="form-msg" role="alert"></div>
    <button class="btn rose" style="margin-top:14px">REGISTER</button>
    <p style="font-size:13px;color:#777">Demo clone: accounts are stored only in this browser.</p></form></div>`;
  window.toggleForgot=()=>{const b=$('#forgot-box');const open=b.style.display!=='none';b.style.display=open?'none':'block';if(!open){const em=$('#fp-email');em.value=$('#li-email').value||'';em.focus();}};
  window.login=e=>{
    e.preventDefault();
    const email=$('#li-email').value.trim().toLowerCase(),pw=$('#li-pass').value,msg=$('#li-msg');
    const acc=accounts().find(a=>a.email===email);
    if(acc&&acc.passHash!==hashPass(email,pw)){msg.textContent='Incorrect password for this account. Use “Forgot your password?” below to reset it.';return;}
    localStorage.setItem('ots_user',JSON.stringify({name:acc?acc.name:'',email}));location.reload();
  };
  window.register=e=>{
    e.preventDefault();
    const email=$('#rg-email').value.trim().toLowerCase(),pw=$('#rg-pass').value,name=$('#rg-name').value.trim(),msg=$('#rg-msg');
    const errs=passErrors(pw);if(errs.length){msg.textContent='Password needs: '+errs.join(', ')+'.';return;}
    const list=accounts(),ex=list.find(a=>a.email===email);
    if(ex){ex.name=name||ex.name;ex.passHash=hashPass(email,pw);}else list.push({name,email,passHash:hashPass(email,pw)});
    saveAccounts(list);
    localStorage.setItem('ots_user',JSON.stringify({name,email}));location.reload();
  };
  window.forgotStep1=()=>{
    const email=$('#fp-email').value.trim().toLowerCase(),msg=$('#fp-msg');
    if(!email){msg.textContent='Enter the email you registered with.';return;}
    if(!accounts().some(a=>a.email===email)){msg.textContent='No account with that email on this device. Register first, or check the spelling.';$('#fp-step2').style.display='none';return;}
    msg.textContent='';$('#fp-step2').style.display='block';$('#fp-new')?.focus();
  };
  window.forgotStep2=()=>{
    const email=$('#fp-email').value.trim().toLowerCase(),a=$('#fp-new').value,b=$('#fp-confirm').value,msg=$('#fp-msg');
    const errs=passErrors(a);if(errs.length){msg.textContent='New password needs: '+errs.join(', ')+'.';return;}
    if(a!==b){msg.textContent='Passwords do not match.';return;}
    const list=accounts(),acc=list.find(x=>x.email===email);if(!acc){msg.textContent='No account with that email on this device.';return;}
    acc.passHash=hashPass(email,a);saveAccounts(list);
    msg.textContent='Password updated — you can now log in with your new password.';
    $('#li-email').value=email;
  };
}
document.addEventListener('DOMContentLoaded',async()=>{
  await loadData();
  const page=document.body.dataset.page;
  ({home:initHome,shop:initShop,product:initProduct,cart:initCart,checkout:initCheckout,wishlist:initWishlist,info:initInfo,account:initAccount}[page]||(()=>{}))();
});
