/* ══════════════════════════════════════════════
   NeolithAI Agency — Shared JS v3.0
══════════════════════════════════════════════ */

/* ── TEXT (English; Polish only on pages with <html lang="pl">) ── */
var NAV_LABELS = {
  en: ['Services','Cases','About','Blog','Contact','Book a Call'],
};
var NAV_KEYS = ['services','cases','about','blog','contact','book'];

var CHAT_TXT = {
  en: { welcome: "Hi, I'm Neo — an AI assistant, not a human. I can answer questions about NeolithAI's services and automation in general. For anything specific to your business, I'll pass you to Yevhenii.", placeholder: "Ask me anything…", error: "Sorry, I'm having trouble connecting right now. Please email us at yevhenii.nohin@neolithai.agency" },
  pl: { welcome: "Cześć, jestem Neo — asystent AI, nie człowiek. Odpowiem na pytania o usługi NeolithAI i o automatyzację. Sprawy dotyczące Twojej firmy przekażę Yevheniiowi.", placeholder: "Zadaj pytanie…", error: "Przepraszam, mam teraz problem z połączeniem. Napisz do nas: yevhenii.nohin@neolithai.agency", retry: "Przepraszam, nie udało się przetworzyć wiadomości. Spróbuj jeszcze raz." },
};

function currentLang() { return document.documentElement.lang === 'pl' ? 'pl' : 'en'; }

function setLang(l) {
  // Nav labels are English; Polish pages have their own menu without data-nav.
  document.querySelectorAll('[data-nav]').forEach(function(link) {
    var idx = NAV_KEYS.indexOf(link.getAttribute('data-nav'));
    if (idx !== -1) link.textContent = NAV_LABELS.en[idx];
  });
  var input = document.getElementById('aiChatInput');
  if (input) input.setAttribute('placeholder', CHAT_TXT[currentLang()].placeholder);
  try { localStorage.removeItem('lang'); } catch(e) {}
}

/* ── THEME ── */
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
  try { localStorage.setItem('theme', t); } catch(e) {}
}
function toggleTheme() {
  var cur = document.documentElement.getAttribute('data-theme');
  applyTheme(cur === 'dark' ? 'light' : 'dark');
}
function initTheme() {
  var saved;
  try { saved = localStorage.getItem('theme'); } catch(e) {}
  if (!saved) saved = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  applyTheme(saved);
}

/* Inject theme toggle into every page */
function injectChrome() {
  var navRight = document.querySelector('.nav-right');
  if (navRight && !navRight.querySelector('.theme-toggle')) {
    var btn = document.createElement('button');
    btn.className = 'theme-toggle';
    btn.setAttribute('aria-label', 'Toggle dark mode');
    btn.setAttribute('onclick', 'toggleTheme()');
    btn.innerHTML = '<i data-lucide="moon" class="ic-sm ic-moon"></i><i data-lucide="sun" class="ic-sm ic-sun"></i>';
    var burger = navRight.querySelector('.burger');
    navRight.insertBefore(btn, burger || null);
  }
}

/* ── RESTAURANTS: entry points on every English page ──
   Menu item "Restaurants" and a visible link to the Polish page. */
function injectRestaurantLinks() {
  if (currentLang() === 'pl') return;
  var path = window.location.pathname.replace(/\.html$/, '');
  var casesLink = document.querySelector('.nav-links a[data-nav="cases"]');
  if (casesLink && !document.querySelector('.nav-links a[href*="restaurants"]')) {
    var li = document.createElement('li');
    li.innerHTML = '<a href="/restaurants">Restaurants</a>';
    if (path === '/restaurants') li.firstChild.classList.add('active');
    casesLink.parentNode.insertAdjacentElement('afterend', li);
  }
  var navRight = document.querySelector('.nav-right');
  if (navRight && !navRight.querySelector('a[href*="/pl/"]')) {
    var pl = document.createElement('a');
    pl.href = '/pl/restauracje';
    pl.className = 'nav-pl';
    pl.setAttribute('hreflang', 'pl');
    pl.setAttribute('lang', 'pl');
    pl.innerHTML = 'PL<span class="nav-pl-full">: restauracje</span>';
    pl.setAttribute('aria-label', 'Dla restauracji, strona po polsku');
    navRight.insertBefore(pl, navRight.firstChild);
  }
  var menu = document.getElementById('mobileMenu');
  if (menu && !menu.querySelector('a[href*="/pl/"]')) {
    var m = document.createElement('a');
    m.href = '/pl/restauracje';
    m.setAttribute('hreflang', 'pl');
    m.setAttribute('lang', 'pl');
    m.textContent = 'Dla restauracji (po polsku)';
    menu.insertBefore(m, menu.firstChild);
  }
}

/* ── NAV ── */
function initNav() {
  var nav = document.getElementById('mainNav');
  if (!nav) return;
  window.addEventListener('scroll', function() {
    nav.classList.toggle('scrolled', window.scrollY > 20);
  });
  var page = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(function(a) {
    var href = a.getAttribute('href') || '';
    if (href === page || (page === 'index.html' && href === '/') || (href.split('#')[0] === page && href.split('#')[0] !== '')) {
      if (!a.classList.contains('nav-cta')) a.classList.add('active');
    }
  });
}

/* ── MOBILE MENU ── */
function toggleMenu() {
  var m = document.getElementById('mobileMenu');
  if (m) m.classList.toggle('open');
}

/* ── SCROLL REVEAL ── */
function initReveal() {
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach(function(el){ el.classList.add('visible'); });
    return;
  }
  var obs = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) { entry.target.classList.add('visible'); obs.unobserve(entry.target); }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(function(el) { obs.observe(el); });
}

/* ── COUNTERS ── */
function initCounters() {
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var obs = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (!entry.isIntersecting) return;
      var el = entry.target;
      var target = parseInt(el.getAttribute('data-count'));
      var suffix = el.getAttribute('data-suffix') || '';
      if (reduced || isNaN(target)) { el.textContent = (isNaN(target)?'':target) + suffix; obs.unobserve(el); return; }
      var duration = 1400, start = 0;
      var step = Math.max(1, Math.ceil(target / (duration / 16)));
      var timer = setInterval(function() {
        start += step;
        if (start >= target) { start = target; clearInterval(timer); }
        el.textContent = start + suffix;
      }, 16);
      obs.unobserve(el);
    });
  }, { threshold: 0.5 });
  document.querySelectorAll('[data-count]').forEach(function(el) { obs.observe(el); });
}

/* ── NEWSLETTER ── */
function initNewsletter() {
  var form = document.getElementById('newsletterForm');
  if (!form) return;
  form.addEventListener('submit', function(e) {
    e.preventDefault();
    var email = form.querySelector('[name="email"]');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
      alert('Please enter a valid email address.'); return;
    }
    fetch('/', { method: 'POST', body: new FormData(form) })
      .then(function() {
        form.style.display = 'none';
        var s = document.getElementById('newsletterSuccess');
        if (s) s.style.display = 'block';
      })
      .catch(function() { alert('Something went wrong. Please try again.'); });
  });
}

/* ── CONTACT FORM ── */
function initContactForm() {
  var form = document.getElementById('contactForm');
  if (!form) return;
  form.addEventListener('submit', function(e) {
    e.preventDefault();
    var name = form.querySelector('[name="name"]');
    var email = form.querySelector('[name="email"]');
    var message = form.querySelector('[name="message"]');
    if (!name.value.trim() || !email.value.trim() || !message.value.trim()) { alert('Please fill in all fields.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) { alert('Please enter a valid email address.'); return; }
    fetch('/', { method: 'POST', body: new FormData(form) })
      .then(function() {
        form.reset();
        var s = document.getElementById('contactSuccess');
        if (s) s.style.display = 'block';
      })
      .catch(function() { alert('Something went wrong. Please try again.'); });
  });
}

/* ══════════════════════════════════════════════
   AI CHAT WIDGET
══════════════════════════════════════════════ */
var chatHistory = [];

function toggleChat() {
  var panel = document.getElementById('aiChatPanel');
  if (!panel) return;
  panel.classList.toggle('open');
  if (panel.classList.contains('open')) {
    var input = document.getElementById('aiChatInput');
    if (input) input.focus();
  }
}
function closeChat() {
  var panel = document.getElementById('aiChatPanel');
  if (panel) panel.classList.remove('open');
}

function addMessage(text, role, isWelcome) {
  var messages = document.getElementById('aiChatMessages');
  if (!messages) return;
  var div = document.createElement('div');
  div.className = 'msg msg-' + (role === 'user' ? 'user' : 'bot');
  if (isWelcome) div.setAttribute('data-welcome', '1');
  div.textContent = text;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
  return div;
}

function showTyping() {
  var messages = document.getElementById('aiChatMessages');
  if (!messages) return null;
  var div = document.createElement('div');
  div.className = 'msg msg-typing';
  div.id = 'typingIndicator';
  div.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
  return div;
}
function removeTyping() { var t = document.getElementById('typingIndicator'); if (t) t.remove(); }
function hideSuggestions() { var s = document.getElementById('aiSuggestions'); if (s) s.style.display = 'none'; }

function persistChat() {
  try { sessionStorage.setItem('neo_chat', JSON.stringify(chatHistory)); } catch(e) {}
}

/* One id per browser tab, so the whole conversation is saved as one record */
function getChatSessionId() {
  var id = null;
  try { id = sessionStorage.getItem('neo_session'); } catch(e) {}
  if (!id) {
    id = 'neo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    try { sessionStorage.setItem('neo_session', id); } catch(e) {}
  }
  return id;
}

async function sendMessage(text) {
  if (!text || !text.trim()) return;
  hideSuggestions();
  addMessage(text, 'user');
  chatHistory.push({ role: 'user', content: text });
  persistChat();
  var input = document.getElementById('aiChatInput');
  if (input) input.value = '';
  showTyping();
  try {
    var response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: chatHistory, sessionId: getChatSessionId() })
    });
    var data = await response.json();
    removeTyping();
    var reply = data.reply || CHAT_TXT[currentLang()].retry || "I'm sorry, I couldn't process that. Please try again.";
    chatHistory.push({ role: 'assistant', content: reply });
    persistChat();
    addMessage(reply, 'bot');
    // The server marks the booking confirmation; save it to Netlify Forms once per conversation
    if (data.booking) {
      var alreadySaved = false;
      try { alreadySaved = sessionStorage.getItem('neo_booked') === '1'; } catch(e) {}
      if (!alreadySaved) {
        saveBooking();
        try { sessionStorage.setItem('neo_booked', '1'); } catch(e) {}
      }
    }
  } catch(e) {
    removeTyping();
    addMessage((CHAT_TXT[currentLang()] || CHAT_TXT.en).error, 'bot');
  }
}

function saveBooking() {
  var fullConvo = chatHistory.map(function(m) { return m.role + ': ' + m.content; }).join('\n\n');
  var form = new FormData();
  form.append('form-name', 'chat-booking');
  form.append('conversation', fullConvo);
  fetch('/', { method: 'POST', body: form }).catch(function() {});
}

function handleChatKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    var input = document.getElementById('aiChatInput');
    if (input) sendMessage(input.value.trim());
  }
}
function sendSuggestion(text) { sendMessage(text); }

function initChat() {
  var messages = document.getElementById('aiChatMessages');
  if (!messages) return;
  var chatInput = document.getElementById('aiChatInput');
  if (chatInput) chatInput.setAttribute('maxlength', '2000');
  var lang = currentLang();
  // Restore prior conversation from this browser session
  var saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('neo_chat') || 'null'); } catch(e) {}
  if (saved && saved.length) {
    chatHistory = saved;
    hideSuggestions();
    saved.forEach(function(m) { addMessage(m.content, m.role === 'user' ? 'user' : 'bot'); });
  } else {
    setTimeout(function() {
      addMessage((CHAT_TXT[lang] || CHAT_TXT.en).welcome, 'bot', true);
    }, 300);
  }
}

/* ── CALENDLY: report a booking made in the embedded widget ──
   The widget posts 'calendly.event_scheduled' to the page; we pass the invitee link
   to our function, which reads the details from Calendly and alerts Telegram + the sheet. */
window.addEventListener('message', function(e) {
  if (e.origin !== 'https://calendly.com' || !e.data || e.data.event !== 'calendly.event_scheduled') return;
  var invitee = e.data.payload && e.data.payload.invitee && e.data.payload.invitee.uri;
  if (!invitee) return;
  try {
    if (sessionStorage.getItem('calendly_reported') === invitee) return;
    sessionStorage.setItem('calendly_reported', invitee);
  } catch (err) {}
  fetch('/.netlify/functions/calendly-booked', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteeUri: invitee, page: location.pathname })
  }).catch(function() {});
});

/* ── BLOG TOGGLE (legacy) ── */
function toggleBlog(id, btn) {
  var body = document.getElementById(id);
  if (!body) return;
  var isOpen = body.style.display === 'block';
  body.style.display = isOpen ? 'none' : 'block';
  btn.textContent = isOpen ? 'Read more ↓' : 'Read less ↑';
}

/* ── COOKIE CONSENT ── */
var COOKIE_TXT = {
  en: { text: 'We don\'t use analytics or advertising cookies. The booking calendar (Calendly) may set its own. Details: ', link: 'Privacy Policy', accept: 'OK' },
  pl: { text: 'Nie używamy plików cookie do analityki ani reklam. Kalendarz rezerwacji (Calendly) może zapisywać własne. Szczegóły: ', link: 'Polityka prywatności (EN)', href: '/privacy', accept: 'OK' },
};
function initCookieConsent() {
  var choice;
  try { choice = localStorage.getItem('cookie_consent'); } catch(e) {}
  if (choice) return;
  var l = currentLang();
  var t = COOKIE_TXT[l] || COOKIE_TXT.en;
  var bar = document.createElement('div');
  bar.id = 'cookieBar';
  bar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:400;max-width:680px;margin:0 auto;background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:0 16px 44px rgba(20,28,40,0.18);padding:16px 18px;display:flex;align-items:center;gap:16px;flex-wrap:wrap;font-family:var(--sans);';
  bar.innerHTML = '<span style="flex:1;min-width:240px;font-size:13.5px;color:var(--text2);line-height:1.55;">' + t.text + '<a href="' + (t.href || 'privacy.html') + '" style="color:var(--accent);font-weight:600;text-decoration:none;">' + t.link + '</a>.</span>' +
    '<div style="display:flex;gap:8px;">' +
    '<button id="ckAccept" style="background:var(--accent);color:#fff;border:none;border-radius:9px;padding:9px 18px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;">' + t.accept + '</button>' +
    '</div>';
  document.body.appendChild(bar);
  function close(val){ try { localStorage.setItem('cookie_consent', val); } catch(e) {} bar.style.display='none'; }
  document.getElementById('ckAccept').addEventListener('click', function(){ close('accepted'); });
}

/* ── GUIDE / LEAD MAGNET ── */
function initGuideForm() {
  var form = document.getElementById('guideForm');
  if (!form) return;
  form.addEventListener('submit', function(e) {
    e.preventDefault();
    var email = form.querySelector('[name="email"]');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
      alert('Please enter a valid email address.'); return;
    }
    fetch('/', { method: 'POST', body: new FormData(form) }).catch(function(){});
    form.style.display = 'none';
    var s = document.getElementById('guideSuccess');
    if (s) { s.style.display = 'block'; if (window.lucide) lucide.createIcons(); }
    // Open the guide for the user right away
    try { window.open('guide-7-processes.html', '_blank'); } catch(err) {}
  });
}

/* ── ICONS ── */
function initIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

/* ── INIT ALL ── */
document.addEventListener('DOMContentLoaded', function() {
  initTheme();
  injectChrome();
  injectRestaurantLinks();
  setLang(currentLang());
  initNav();
  initReveal();
  initCounters();
  initNewsletter();
  initContactForm();
  initGuideForm();
  initChat();
  initCookieConsent();
  initIcons();
});
