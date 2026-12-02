import './styles/main.css';
import QRCode from 'qrcode';
import { DEFAULT_CMS, DEFAULT_SECTIONS } from './data/defaults.js';
import { firebaseConfigured } from './config/firebase.js';
import {
  fetchPublicCms,
  getRememberedCodes,
  loadLocalCms,
  loginAdminWithEmail,
  loginAdminWithGoogle,
  logoutAdminSession,
  lookupPublicStatus,
  observeAdminAuth,
  removeRegistrationRecord,
  requestAdminEmailVerification,
  saveCmsToFirestore,
  submitRegistrationRecord,
  submitVisitorTicketRecord,
  subscribeAdminCollections,
  updateRegistrationVerification,
  verifyAdminAuthorization,
} from './services/festivalService.js';
import { el, setupDialogLightDismiss, showToast } from './utils/dom.js';
import { refreshIcons } from './utils/icons.js';
import {
  sanitizeCsvCell,
  sanitizeHexColor,
  sanitizeImageUrl,
} from './utils/security.js';

const FALLBACK_LOGO = './assets/jpfest-placeholder.svg';
const ADMIN_WHATSAPP = String(import.meta.env.VITE_ADMIN_WHATSAPP || '6281269002027').replace(/\D/g, '');

const state = {
  cms: loadLocalCms(),
  activeFilter: 'all',
  activeDay: 1,
  lastRegRecord: null,
  adminUser: null,
  registrations: [],
  tickets: [],
  unsubAdminData: null,
};

/* ========================================================================= */
/* HELPERS & THEME APPLICATION                                               */
/* ========================================================================= */

function createLucideIcon(name, className) {
  return el('i', { dataset: { lucide: name }, className, 'aria-hidden': 'true' });
}

function getLogoFallbackHandler(img) {
  img.addEventListener('error', () => {
    if (!img.dataset.fallbackApplied) {
      img.dataset.fallbackApplied = '1';
      img.src = FALLBACK_LOGO;
    }
  });
}

function applyThemeAndCms() {
  const cms = state.cms;
  const setText = (id, text) => {
    const node = document.getElementById(id);
    if (node) node.textContent = text || '';
  };

  setText('heroBadgeDisplay', cms.heroBadge);
  setText('heroSubtitleDisplay', cms.heroSubtitle);
  setText('heroDateDisplay', cms.heroDate);
  setText('heroLocationDisplay', cms.heroLocation);
  setText('heroStatusDisplay', cms.heroStatusLabel || 'Gelombang I Dibuka');
  setText('aboutTitleDisplay', cms.aboutTitle);
  setText('aboutDescDisplay', cms.aboutDesc);
  setText('liveAnnouncementDisplay', cms.announcement);

  // Safe Hero Title rendering without innerHTML
  const titleEl = document.getElementById('heroTitleDisplay');
  if (titleEl) {
    titleEl.replaceChildren();
    const rawTitle = String(cms.heroTitle || '');
    const highlight = 'Jeumpa Puteh Festival';
    const idx = rawTitle.indexOf(highlight);
    if (idx !== -1) {
      titleEl.appendChild(document.createTextNode(rawTitle.slice(0, idx)));
      titleEl.appendChild(el('span', { className: 'text-gradient-gold', textContent: highlight }));
      titleEl.appendChild(document.createTextNode(rawTitle.slice(idx + highlight.length)));
    } else {
      titleEl.textContent = rawTitle;
    }
  }

  // Apply validated theme CSS variables
  const design = { ...DEFAULT_CMS.design, ...(cms.design || {}) };
  const primary = sanitizeHexColor(design.primaryColor, DEFAULT_CMS.design.primaryColor);
  const mid = sanitizeHexColor(design.midColor, DEFAULT_CMS.design.midColor);
  const accent = sanitizeHexColor(design.accentColor, DEFAULT_CMS.design.accentColor);
  const pageBg = sanitizeHexColor(design.pageBgColor, DEFAULT_CMS.design.pageBgColor);

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--theme-primary', primary);
  rootStyle.setProperty('--theme-primary-mid', mid);
  rootStyle.setProperty('--theme-accent', accent);
  rootStyle.setProperty('--theme-accent-dark', accent);
  rootStyle.setProperty('--theme-page-bg', pageBg);

  const safeLogo = sanitizeImageUrl(design.logoSrc, FALLBACK_LOGO);
  document.querySelectorAll('.jp-logo-img').forEach((img) => {
    delete img.dataset.fallbackApplied;
    img.src = safeLogo;
  });

  const safeBgUrl = sanitizeImageUrl(design.heroBgImageUrl, '');
  if (design.heroBgStyle === 'gradient') {
    rootStyle.setProperty('--hero-bg-image', `linear-gradient(135deg, ${primary} 0%, ${mid} 100%)`);
    rootStyle.setProperty('--hero-bg-size', 'cover');
    rootStyle.setProperty('--hero-bg-pos', 'center');
  } else if (design.heroBgStyle === 'solid') {
    rootStyle.setProperty('--hero-bg-image', 'none');
  } else if (design.heroBgStyle === 'image' && safeBgUrl) {
    rootStyle.setProperty(
      '--hero-bg-image',
      `linear-gradient(rgba(2, 20, 15, 0.78), rgba(2, 20, 15, 0.85)), url("${safeBgUrl}")`
    );
    rootStyle.setProperty('--hero-bg-size', 'cover');
    rootStyle.setProperty('--hero-bg-pos', 'center');
  } else {
    rootStyle.setProperty(
      '--hero-bg-image',
      `radial-gradient(rgba(251, 191, 36, 0.14) 1px, transparent 1px), radial-gradient(rgba(251, 191, 36, 0.08) 1px, ${primary} 1px)`
    );
    rootStyle.setProperty('--hero-bg-size', '36px 36px');
    rootStyle.setProperty('--hero-bg-pos', '0 0, 18px 18px');
  }

  // Section order & visibility
  const sections = cms.sections || DEFAULT_SECTIONS;
  sections.forEach((sec, idx) => {
    const secEl = document.getElementById(sec.id);
    if (!secEl) return;
    secEl.style.order = String(idx);
    secEl.classList.toggle('hidden', sec.visible === false);
  });

  renderCompetitions(state.activeFilter);
  renderSchedule(state.activeDay);
  renderFaqs();
  renderAdminCmsControls();
  refreshIcons();
}

/* ========================================================================= */
/* PUBLIC SECTION RENDERERS (SAFE DOM API)                                   */
/* ========================================================================= */

function renderCompetitions(filter = 'all') {
  state.activeFilter = filter;
  const grid = document.getElementById('competitionsGrid');
  if (!grid) return;

  const layout = state.cms.compLayout || 'grid-3';
  if (layout === 'grid-2') {
    grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-6';
  } else if (layout === 'list') {
    grid.className = 'grid grid-cols-1 gap-4 max-w-4xl mx-auto';
  } else {
    grid.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6';
  }

  const visible = (state.cms.competitions || []).filter((c) => c.visible !== false);
  const items = filter === 'all' ? visible : visible.filter((c) => c.category === filter);

  grid.replaceChildren();
  if (items.length === 0) {
    grid.appendChild(
      el('div', {
        className: 'col-span-full text-center py-10 text-slate-500 text-sm',
        textContent: 'Belum ada cabang lomba aktif pada kategori ini.',
      })
    );
    return;
  }

  for (const item of items) {
    if (layout === 'list') {
      grid.appendChild(
        el(
          'article',
          {
            className:
              'bg-white rounded-2xl border border-stone-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-emerald-300 hover:shadow-md transition',
          },
          [
            el('div', { className: 'space-y-1.5' }, [
              el('div', { className: 'flex flex-wrap items-center gap-2' }, [
                el('span', {
                  className: 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200',
                  textContent: item.categoryLabel,
                }),
                el('span', {
                  className: 'text-xs font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg',
                  textContent: item.quota,
                }),
                el('span', { className: 'text-xs text-slate-600', textContent: `• ${item.level}` }),
              ]),
              el('h3', { className: 'font-serif text-xl font-bold theme-text-primary', textContent: item.title }),
              el('p', { className: 'text-sm text-slate-600', textContent: item.desc }),
            ]),
            el('div', { className: 'sm:text-right shrink-0 space-y-2' }, [
              el('p', { className: 'font-bold text-sm text-emerald-900', textContent: item.fee }),
              el(
                'button',
                {
                  type: 'button',
                  className:
                    'w-full sm:w-auto py-2.5 px-5 rounded-xl theme-bg-mid text-white text-xs font-semibold transition inline-flex items-center justify-center gap-2 cursor-pointer',
                  onClick: () => openRegisterModal(item.title),
                },
                [el('span', { textContent: 'Daftar' }), createLucideIcon('arrow-right', 'w-4 h-4')]
              ),
            ]),
          ]
        )
      );
    } else {
      grid.appendChild(
        el(
          'article',
          {
            className:
              'bg-white rounded-3xl border border-stone-200 p-6 flex flex-col justify-between hover:border-emerald-300 hover:shadow-xl transition',
          },
          [
            el('div', {}, [
              el('div', { className: 'flex items-center justify-between gap-2 mb-4' }, [
                el('span', {
                  className: 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200',
                  textContent: item.categoryLabel,
                }),
                el('span', {
                  className: 'text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg',
                  textContent: item.quota,
                }),
              ]),
              el(
                'div',
                { className: 'w-11 h-11 rounded-2xl theme-bg-primary theme-text-accent flex items-center justify-center mb-4' },
                [createLucideIcon(item.icon || 'award', 'w-5 h-5')]
              ),
              el('h3', { className: 'font-serif text-xl font-bold theme-text-primary mb-2', textContent: item.title }),
              el('p', { className: 'text-sm text-slate-600 leading-relaxed mb-4', textContent: item.desc }),
            ]),
            el('div', { className: 'pt-4 border-t border-stone-100 space-y-3' }, [
              el('div', { className: 'flex items-center justify-between text-xs gap-2' }, [
                el('span', { className: 'text-slate-600' }, [
                  'Kategori: ',
                  el('strong', { className: 'text-slate-800', textContent: item.level }),
                ]),
                el('span', { className: 'font-bold text-emerald-900', textContent: item.fee }),
              ]),
              el(
                'button',
                {
                  type: 'button',
                  className:
                    'w-full py-2.5 px-4 rounded-xl theme-bg-mid text-white text-sm font-semibold transition flex items-center justify-center gap-2 cursor-pointer',
                  onClick: () => openRegisterModal(item.title),
                },
                [el('span', { textContent: 'Daftar Cabang Ini' }), createLucideIcon('arrow-right', 'w-4 h-4')]
              ),
            ]),
          ]
        )
      );
    }
  }
  refreshIcons();
}

function renderSchedule(dayNum = 1) {
  state.activeDay = dayNum;
  [1, 2, 3].forEach((d) => {
    const btn = document.getElementById(`dayBtn${d}`);
    if (!btn) return;
    const isActive = d === dayNum;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.className = isActive
      ? 'day-btn py-2.5 sm:py-3 px-2 sm:px-4 rounded-xl text-xs sm:text-sm font-bold theme-bg-mid text-white shadow transition cursor-pointer'
      : 'day-btn py-2.5 sm:py-3 px-2 sm:px-4 rounded-xl text-xs sm:text-sm font-bold text-slate-600 hover:text-emerald-950 transition cursor-pointer';
  });

  const container = document.getElementById('scheduleContainer');
  if (!container) return;
  const schedules = state.cms.schedules || DEFAULT_CMS.schedules;
  const items = schedules[dayNum] || schedules[String(dayNum)] || [];

  container.replaceChildren();
  for (const s of items) {
    container.appendChild(
      el(
        'div',
        {
          className:
            'bg-stone-50 border border-stone-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-emerald-300 transition',
        },
        [
          el('div', { className: 'space-y-1' }, [
            el(
              'div',
              { className: 'inline-flex items-center gap-2 text-xs font-bold text-amber-800 bg-amber-100/80 px-2.5 py-1 rounded-lg' },
              [createLucideIcon('clock', 'w-3.5 h-3.5'), el('span', { textContent: s.time })]
            ),
            el('h3', { className: 'font-serif text-lg font-bold theme-text-primary pt-1', textContent: s.title }),
            el('p', { className: 'text-sm text-slate-600', textContent: s.desc }),
          ]),
          el('div', { className: 'sm:text-right shrink-0' }, [
            el(
              'span',
              {
                className:
                  'inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 bg-white border border-stone-200 px-3 py-1.5 rounded-xl',
              },
              [createLucideIcon('map-pin', 'w-3.5 h-3.5 text-amber-600'), el('span', { textContent: s.loc })]
            ),
          ]),
        ]
      )
    );
  }
  refreshIcons();
}

function renderFaqs() {
  const container = document.getElementById('faqContainer');
  if (!container) return;
  const visibleFaqs = (state.cms.faqs || []).filter((f) => f.visible !== false);

  container.replaceChildren();
  for (const f of visibleFaqs) {
    container.appendChild(
      el(
        'details',
        {
          className:
            'group bg-stone-50 border border-stone-200 rounded-2xl p-5 open:bg-emerald-50/40 open:border-emerald-200 transition',
        },
        [
          el(
            'summary',
            { className: 'flex justify-between items-center font-semibold theme-text-primary cursor-pointer list-none gap-4' },
            [el('span', { textContent: f.q }), createLucideIcon('chevron-down', 'w-5 h-5 text-emerald-700 group-open:rotate-180 transition shrink-0')]
          ),
          el('p', { className: 'text-sm text-slate-600 mt-3 leading-relaxed', textContent: f.a }),
        ]
      )
    );
  }
  refreshIcons();
}

function renderRememberedCodes() {
  const container = document.getElementById('rememberedCodesBox');
  if (!container) return;
  const codes = getRememberedCodes();
  container.replaceChildren();

  if (codes.length === 0) {
    container.classList.add('hidden');
    return;
  }

  container.classList.remove('hidden');
  container.appendChild(
    el('span', { className: 'text-xs text-slate-500 mr-1', textContent: 'Riwayat kode di perangkat ini:' })
  );
  for (const item of codes.slice(0, 4)) {
    container.appendChild(
      el('button', {
        type: 'button',
        className:
          'px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-emerald-50 border border-stone-200 font-mono text-xs text-emerald-900 cursor-pointer transition',
        textContent: item.code,
        onClick: () => {
          const input = document.getElementById('statusQueryInput');
          if (input) input.value = item.code;
          runStatusLookup(item.code);
        },
      })
    );
  }
}

/* ========================================================================= */
/* MODALS & REGISTRATION / E-TICKET FLOW                                     */
/* ========================================================================= */

function openRegisterModal(selectedTitle = '') {
  const dialog = document.getElementById('registerModal');
  const select = document.getElementById('regCategory');
  if (!dialog || !select) return;

  select.replaceChildren();
  const activeComps = (state.cms.competitions || []).filter((c) => c.visible !== false);
  for (const c of activeComps) {
    const opt = el('option', {
      value: c.title,
      textContent: `${c.title} (${c.fee})`,
      selected: c.title === selectedTitle,
    });
    select.appendChild(opt);
  }

  document.getElementById('registerFormSection')?.classList.remove('hidden');
  document.getElementById('registerSuccessSection')?.classList.add('hidden');
  dialog.showModal();
  refreshIcons();
}

function openTicketModal() {
  const dialog = document.getElementById('ticketModal');
  if (!dialog) return;
  document.getElementById('ticketFormSection')?.classList.remove('hidden');
  document.getElementById('ticketSuccessSection')?.classList.add('hidden');
  dialog.showModal();
  refreshIcons();
}

async function handleRegistrationSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const btn = document.getElementById('regSubmitBtn');
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Menyimpan Pendaftaran...';

  try {
    const result = await submitRegistrationRecord({
      category: document.getElementById('regCategory').value,
      fullName: document.getElementById('regFullName').value,
      institution: document.getElementById('regInstitution').value,
      phone: document.getElementById('regPhone').value,
      teamName: document.getElementById('regTeamName').value,
      notes: document.getElementById('regNotes').value,
    });

    state.lastRegRecord = result;
    const codeEl = document.getElementById('generatedRegCode');
    if (codeEl) codeEl.textContent = result.regCode;

    // Build pre-filled WhatsApp confirmation link
    const waLink = document.getElementById('waConfirmLink');
    if (waLink) {
      const msg = [
        'Halo Panitia JP Fest 2027,',
        'Saya ingin mengonfirmasi pendaftaran lomba:',
        `• Kode Registrasi: ${result.regCode}`,
        `• Nama: ${result.fullName}`,
        `• Instansi: ${result.institution}`,
        `• Cabang: ${result.category}`,
      ].join('\n');
      waLink.href = `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(msg)}`;
    }

    document.getElementById('registerFormSection')?.classList.add('hidden');
    document.getElementById('registerSuccessSection')?.classList.remove('hidden');
    renderRememberedCodes();
    showToast('Pendaftaran berhasil disimpan ke database panitia!');
    form.reset();
  } catch (err) {
    showToast(err.message || 'Gagal menyimpan pendaftaran.');
  } finally {
    btn.disabled = false;
    btn.replaceChildren(el('span', { textContent: 'Kirim Pendaftaran' }), createLucideIcon('send', 'w-4 h-4'));
    refreshIcons();
  }
}

async function handleTicketSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const btn = document.getElementById('visSubmitBtn');
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Menerbitkan E-Ticket...';

  try {
    const result = await submitVisitorTicketRecord({
      name: document.getElementById('visName').value,
      phone: document.getElementById('visPhone').value,
      visitDay: document.getElementById('visDay').value,
    });

    const codeEl = document.getElementById('generatedTicketCode');
    const holderEl = document.getElementById('generatedTicketHolder');
    const qrCanvas = document.getElementById('ticketQrCanvas');

    if (codeEl) codeEl.textContent = result.ticketCode;
    if (holderEl) holderEl.textContent = `${result.name} • ${result.visitDay}`;

    if (qrCanvas) {
      await QRCode.toCanvas(qrCanvas, result.ticketCode, {
        width: 148,
        margin: 1,
        color: { dark: '#022c22', light: '#ffffff' },
      });
    }

    document.getElementById('ticketFormSection')?.classList.add('hidden');
    document.getElementById('ticketSuccessSection')?.classList.remove('hidden');
    renderRememberedCodes();
    showToast('E-Ticket pengunjung berhasil diterbitkan!');
    form.reset();
  } catch (err) {
    showToast(err.message || 'Gagal menerbitkan E-Ticket.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Terbitkan E-Ticket Sekarang';
  }
}

async function runStatusLookup(rawQuery) {
  const box = document.getElementById('statusResultBox');
  if (!box) return;
  box.classList.remove('hidden');
  box.replaceChildren(el('p', { className: 'text-sm text-slate-500 text-center', textContent: 'Memeriksa data...' }));

  try {
    const data = await lookupPublicStatus(rawQuery);
    box.replaceChildren();
    if (!data) {
      box.appendChild(
        el('p', { className: 'text-sm text-red-600 font-medium text-center' }, [
          'Data dengan kode ',
          el('strong', { textContent: rawQuery.trim().toUpperCase() }),
          ' tidak ditemukan.',
        ])
      );
      return;
    }

    const isPositive = data.status === 'Terverifikasi' || data.status === 'Tiket Aktif';
    box.appendChild(
      el('div', { className: 'flex flex-col sm:flex-row sm:items-center justify-between gap-3' }, [
        el('div', {}, [
          el('span', {
            className: `text-xs font-mono font-bold ${data.kind === 'ticket' ? 'text-amber-700' : 'text-emerald-800'}`,
            textContent: data.code,
          }),
          el('h3', { className: 'font-bold text-base text-slate-900', textContent: data.maskedName }),
          el('p', {
            className: 'text-xs text-slate-600 mt-0.5',
            textContent: `${data.kind === 'ticket' ? 'E-Ticket Pengunjung' : 'Cabang Lomba'} • ${data.label}`,
          }),
        ]),
        el('span', {
          className: `px-3 py-1.5 rounded-full text-xs font-bold self-start sm:self-center ${
            isPositive ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
          }`,
          textContent: data.status,
        }),
      ])
    );
  } catch (err) {
    box.replaceChildren(
      el('p', { className: 'text-sm text-red-600 font-medium text-center', textContent: err.message })
    );
  }
}

/* ========================================================================= */
/* ADMIN AUTH & DASHBOARD                                                    */
/* ========================================================================= */

function openAdminModal() {
  const dialog = document.getElementById('adminModal');
  if (!dialog) return;
  updateAdminModalView();
  dialog.showModal();
  refreshIcons();
}

function updateAdminModalView() {
  const loginView = document.getElementById('adminLoginView');
  const dashView = document.getElementById('adminDashboardView');
  const configWarn = document.getElementById('adminFirebaseWarning');

  if (configWarn) {
    configWarn.classList.toggle('hidden', firebaseConfigured);
  }

  if (state.adminUser) {
    loginView?.classList.add('hidden');
    dashView?.classList.remove('hidden');
    renderAdminStatsAndTable();
    renderAdminCmsControls();
  } else {
    loginView?.classList.remove('hidden');
    dashView?.classList.add('hidden');
  }
}

function renderAdminStatsAndTable() {
  const totalReg = state.registrations.length;
  const verifiedReg = state.registrations.filter((r) => r.status === 'Terverifikasi').length;
  const pendingReg = totalReg - verifiedReg;

  const setNum = (id, val) => {
    const node = document.getElementById(id);
    if (node) node.textContent = String(val);
  };
  setNum('statTotalReg', totalReg);
  setNum('statVerifiedReg', verifiedReg);
  setNum('statPendingReg', pendingReg);
  setNum('statTotalTickets', state.tickets.length);

  const tbody = document.getElementById('adminTableBody');
  if (!tbody) return;
  tbody.replaceChildren();

  if (totalReg === 0) {
    tbody.appendChild(
      el('tr', {}, [
        el('td', {
          colspan: '6',
          className: 'py-8 text-center text-slate-400 text-sm',
          textContent: 'Belum ada data pendaftar.',
        }),
      ])
    );
    return;
  }

  for (const reg of state.registrations) {
    const isVer = reg.status === 'Terverifikasi';
    tbody.appendChild(
      el('tr', { className: 'hover:bg-stone-50' }, [
        el('td', { className: 'py-3 px-4 font-mono text-xs font-bold text-emerald-900', textContent: reg.regCode }),
        el('td', { className: 'py-3 px-4' }, [
          el('p', { className: 'font-semibold text-slate-800', textContent: reg.fullName }),
          el('p', {
            className: 'text-xs text-slate-500',
            textContent: `${reg.institution}${reg.teamName ? ` • Tim: ${reg.teamName}` : ''}`,
          }),
        ]),
        el('td', { className: 'py-3 px-4 text-xs font-medium text-slate-700', textContent: reg.category }),
        el('td', { className: 'py-3 px-4 text-xs text-slate-600', textContent: reg.phone }),
        el('td', { className: 'py-3 px-4' }, [
          el('span', {
            className: `px-2.5 py-1 rounded-full text-[11px] font-bold ${
              isVer ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`,
            textContent: reg.status,
          }),
        ]),
        el('td', { className: 'py-3 px-4 text-right space-x-1 whitespace-nowrap' }, [
          el('button', {
            type: 'button',
            className: `px-2.5 py-1 rounded-lg text-xs font-semibold ${
              isVer ? 'bg-stone-200 text-slate-700' : 'theme-bg-mid text-white'
            } hover:opacity-90 cursor-pointer`,
            textContent: isVer ? 'Batalkan' : 'Verifikasi',
            onClick: async () => {
              const nextStatus = isVer ? 'Menunggu Verifikasi' : 'Terverifikasi';
              try {
                await updateRegistrationVerification(reg.regCode, nextStatus);
                showAdminSaveFeedback(`Status ${reg.regCode} diperbarui menjadi "${nextStatus}".`);
              } catch (err) {
                showAdminSaveFeedback(err.message || 'Gagal memperbarui status.', { isError: true });
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'px-2 py-1 rounded-lg text-xs font-semibold bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer',
            textContent: 'Hapus',
            onClick: async () => {
              try {
                await removeRegistrationRecord(reg.regCode);
                showAdminSaveFeedback(`Data pendaftar ${reg.regCode} berhasil dihapus.`);
              } catch (err) {
                showAdminSaveFeedback(err.message || 'Gagal menghapus data.', { isError: true });
              }
            },
          }),
        ]),
      ])
    );
  }
}

function renderAdminCmsControls() {
  const cms = state.cms;
  const fields = {
    cmsHeroBadge: cms.heroBadge,
    cmsHeroTitle: cms.heroTitle,
    cmsHeroSubtitle: cms.heroSubtitle,
    cmsHeroDate: cms.heroDate,
    cmsHeroLocation: cms.heroLocation,
    cmsAboutTitle: cms.aboutTitle,
    cmsAboutDesc: cms.aboutDesc,
    adminAnnouncementInput: cms.announcement,
  };
  for (const [id, value] of Object.entries(fields)) {
    const input = document.getElementById(id);
    if (input && document.activeElement !== input) {
      input.value = value || '';
    }
  }

  const design = { ...DEFAULT_CMS.design, ...(cms.design || {}) };
  const syncColor = (inputId, hexId, val) => {
    const inp = document.getElementById(inputId);
    const hex = document.getElementById(hexId);
    if (inp) inp.value = val;
    if (hex) hex.textContent = val;
  };
  syncColor('designPrimaryColor', 'designPrimaryHex', sanitizeHexColor(design.primaryColor, '#022c22'));
  syncColor('designMidColor', 'designMidHex', sanitizeHexColor(design.midColor, '#064e3b'));
  syncColor('designAccentColor', 'designAccentHex', sanitizeHexColor(design.accentColor, '#f59e0b'));
  syncColor('designPageBgColor', 'designPageBgHex', sanitizeHexColor(design.pageBgColor, '#fafaf9'));

  const bgStyleSel = document.getElementById('designHeroBgStyle');
  const bgImgControls = document.getElementById('heroBgImageControls');
  const bgUrlInput = document.getElementById('designHeroBgUrl');
  const logoUrlInput = document.getElementById('designLogoUrl');
  if (bgStyleSel) {
    bgStyleSel.value = design.heroBgStyle || 'pattern';
    bgImgControls?.classList.toggle('hidden', bgStyleSel.value !== 'image');
  }
  if (bgUrlInput && document.activeElement !== bgUrlInput) {
    bgUrlInput.value = design.heroBgImageUrl || '';
  }
  if (logoUrlInput && document.activeElement !== logoUrlInput) {
    logoUrlInput.value = design.logoSrc || '';
  }

  // Competitions CMS List
  const compList = document.getElementById('cmsCompetitionsList');
  if (compList) {
    compList.replaceChildren();
    for (const c of cms.competitions || []) {
      const hidden = c.visible === false;
      compList.appendChild(
        el(
          'div',
          { className: `p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${hidden ? 'bg-stone-50 opacity-65' : ''}` },
          [
            el('div', {}, [
              el('div', { className: 'flex items-center gap-2' }, [
                el('span', { className: 'font-bold text-sm theme-text-primary', textContent: c.title }),
                el('span', {
                  className: `px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    hidden ? 'bg-stone-200 text-slate-600' : 'bg-emerald-100 text-emerald-800'
                  }`,
                  textContent: hidden ? 'Tersembunyi' : 'Ditampilkan',
                }),
              ]),
              el('p', { className: 'text-xs text-slate-500', textContent: `${c.categoryLabel} • ${c.level} • ${c.fee}` }),
            ]),
            el('div', { className: 'flex items-center gap-1.5 shrink-0' }, [
              el('button', {
                type: 'button',
                className: 'px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-slate-700 cursor-pointer',
                textContent: hidden ? 'Tampilkan' : 'Sembunyikan',
                onClick: async () => {
                  c.visible = hidden;
                  await persistCmsChanges(hidden ? 'Cabang lomba ditampilkan.' : 'Cabang lomba disembunyikan.');
                },
              }),
              el('button', {
                type: 'button',
                className: 'px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer',
                textContent: 'Edit',
                onClick: () => populateCompEditForm(c),
              }),
              el('button', {
                type: 'button',
                className: 'px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer',
                textContent: 'Hapus',
                onClick: async () => {
                  state.cms.competitions = state.cms.competitions.filter((item) => item.id !== c.id);
                  await persistCmsChanges('Cabang lomba dihapus.');
                },
              }),
            ]),
          ]
        )
      );
    }
  }

  // FAQ CMS List
  const faqList = document.getElementById('cmsFaqList');
  if (faqList) {
    faqList.replaceChildren();
    for (const f of cms.faqs || []) {
      faqList.appendChild(
        el('div', { className: 'p-3 bg-white rounded-xl border border-stone-200 flex items-center justify-between gap-3' }, [
          el('div', { className: 'min-w-0' }, [
            el('p', { className: 'text-xs font-bold text-slate-800 truncate', textContent: f.q }),
            el('p', { className: 'text-[11px] text-slate-500 truncate', textContent: f.a }),
          ]),
          el('button', {
            type: 'button',
            className: 'px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold shrink-0 cursor-pointer',
            textContent: 'Hapus',
            onClick: async () => {
              state.cms.faqs = state.cms.faqs.filter((item) => item.id !== f.id);
              await persistCmsChanges('Item FAQ dihapus.');
            },
          }),
        ])
      );
    }
  }

  // Layout options highlight
  ['grid-3', 'grid-2', 'list'].forEach((mode) => {
    const btn = document.getElementById(`layoutOpt-${mode}`);
    if (!btn) return;
    btn.className =
      (cms.compLayout || 'grid-3') === mode
        ? 'layout-opt-btn p-3.5 rounded-xl border-2 border-emerald-900 bg-emerald-50/40 text-left transition cursor-pointer'
        : 'layout-opt-btn p-3.5 rounded-xl border border-stone-200 bg-white text-left transition cursor-pointer';
  });

  // Section Order List
  const secList = document.getElementById('cmsSectionOrderList');
  if (secList) {
    secList.replaceChildren();
    const secs = cms.sections || DEFAULT_SECTIONS;
    secs.forEach((s, idx) => {
      secList.appendChild(
        el('div', { className: 'p-3 bg-white rounded-xl border border-stone-200 flex items-center justify-between gap-3' }, [
          el('div', { className: 'flex items-center gap-2.5' }, [
            el('span', {
              className: 'w-6 h-6 rounded-lg bg-stone-100 text-slate-600 text-xs font-bold flex items-center justify-center',
              textContent: String(idx + 1),
            }),
            el('span', {
              className: `text-sm font-semibold ${s.visible === false ? 'text-slate-400 line-through' : 'text-slate-800'}`,
              textContent: s.label,
            }),
          ]),
          el('div', { className: 'flex items-center gap-1.5' }, [
            el('button', {
              type: 'button',
              disabled: idx === 0,
              className:
                'px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer',
              textContent: '↑',
              title: 'Geser Naik',
              onClick: async () => {
                if (idx === 0) return;
                [secs[idx], secs[idx - 1]] = [secs[idx - 1], secs[idx]];
                await persistCmsChanges('Urutan seksi diperbarui.');
              },
            }),
            el('button', {
              type: 'button',
              disabled: idx === secs.length - 1,
              className:
                'px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 disabled:opacity-40 text-xs font-bold text-slate-700 cursor-pointer',
              textContent: '↓',
              title: 'Geser Turun',
              onClick: async () => {
                if (idx >= secs.length - 1) return;
                [secs[idx], secs[idx + 1]] = [secs[idx + 1], secs[idx]];
                await persistCmsChanges('Urutan seksi diperbarui.');
              },
            }),
            el('button', {
              type: 'button',
              className: `px-2.5 py-1 rounded-lg text-xs font-semibold ${
                s.visible === false ? 'theme-bg-mid text-white' : 'bg-amber-100 text-amber-900'
              } cursor-pointer`,
              textContent: s.visible === false ? 'Tampilkan' : 'Sembunyikan',
              onClick: async () => {
                s.visible = s.visible === false;
                await persistCmsChanges(s.visible ? `Seksi "${s.label}" ditampilkan.` : `Seksi "${s.label}" disembunyikan.`);
              },
            }),
          ]),
        ])
      );
    });
  }
}

function populateCompEditForm(item) {
  document.getElementById('cmsCompId').value = item.id;
  document.getElementById('cmsCompTitle').value = item.title;
  document.getElementById('cmsCompCategory').value = item.category;
  document.getElementById('cmsCompLevel').value = item.level;
  document.getElementById('cmsCompFee').value = item.fee;
  document.getElementById('cmsCompQuota').value = item.quota;
  document.getElementById('cmsCompDesc').value = item.desc;
  document.getElementById('cmsCompFormHeading').textContent = `Edit Cabang Lomba: ${item.title}`;
  document.getElementById('cmsCompCancelEditBtn')?.classList.remove('hidden');
}

function resetCompForm() {
  document.getElementById('cmsCompId').value = '';
  document.getElementById('cmsCompForm')?.reset();
  document.getElementById('cmsCompFormHeading').textContent = 'Tambah Cabang Lomba / Partisipasi Baru';
  document.getElementById('cmsCompCancelEditBtn')?.classList.add('hidden');
}

let adminBannerTimer = null;

function showAdminSaveFeedback(message, { isError = false, statusElId = null } = {}) {
  const banner = document.getElementById('adminSaveBanner');
  const textEl = document.getElementById('adminSaveBannerText');
  const iconWrap = document.getElementById('adminSaveBannerIconWrap');

  const timeStr = new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (banner && textEl) {
    banner.className = `sticky top-2 z-20 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 shadow-md animate-fade-in ${
      isError
        ? 'bg-red-50 border-red-300 text-red-900'
        : 'bg-emerald-50 border-emerald-300 text-emerald-950'
    }`;

    if (iconWrap) {
      iconWrap.replaceChildren(
        createLucideIcon(
          isError ? 'info' : 'check-circle-2',
          `w-5 h-5 shrink-0 ${isError ? 'text-red-600' : 'text-emerald-700'}`
        )
      );
    }

    textEl.textContent = isError
      ? `Gagal menyimpan: ${message}`
      : `Tersimpan (${timeStr}) • ${message}`;
    banner.classList.remove('hidden');
    refreshIcons();

    clearTimeout(adminBannerTimer);
    if (!isError) {
      adminBannerTimer = setTimeout(() => {
        banner.classList.add('hidden');
      }, 6000);
    }
  }

  if (statusElId) {
    const inlineEl = document.getElementById(statusElId);
    if (inlineEl) {
      inlineEl.className = `text-xs font-semibold ${isError ? 'text-red-600' : 'text-emerald-700'}`;
      inlineEl.textContent = isError ? `Gagal: ${message}` : `✓ Tersimpan (${timeStr})`;
      inlineEl.classList.remove('hidden');
      clearTimeout(inlineEl._hideTimer);
      if (!isError) {
        inlineEl._hideTimer = setTimeout(() => {
          inlineEl.classList.add('hidden');
        }, 5000);
      }
    }
  }
}

async function persistCmsChanges(successMsg, triggerBtn = null, statusElId = null) {
  let originalLabel = '';
  if (triggerBtn) {
    if (!triggerBtn.dataset.defaultLabel) {
      triggerBtn.dataset.defaultLabel = triggerBtn.textContent;
    }
    originalLabel = triggerBtn.dataset.defaultLabel;
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Menyimpan...';
  }

  applyThemeAndCms();
  try {
    await saveCmsToFirestore(state.cms);
    showAdminSaveFeedback(successMsg, { statusElId });
    showToast(successMsg);
    if (triggerBtn) {
      triggerBtn.textContent = '✓ Tersimpan!';
      clearTimeout(triggerBtn._labelTimer);
      triggerBtn._labelTimer = setTimeout(() => {
        triggerBtn.textContent = originalLabel;
      }, 2000);
    }
  } catch (err) {
    showAdminSaveFeedback(err.message || 'Gagal menyimpan perubahan.', { isError: true, statusElId });
    showToast(err.message);
    if (triggerBtn) {
      triggerBtn.textContent = originalLabel;
    }
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
    }
  }
}

function exportParticipantsCSV() {
  if (state.registrations.length === 0) {
    showAdminSaveFeedback('Belum ada data pendaftar untuk diekspor.', { isError: true });
    return;
  }
  const headers = ['Kode Registrasi', 'Nama Lengkap', 'Instansi', 'Cabang Lomba', 'WhatsApp', 'Nama Tim', 'Status'];
  const rows = state.registrations.map((r) =>
    [
      sanitizeCsvCell(r.regCode),
      sanitizeCsvCell(r.fullName),
      sanitizeCsvCell(r.institution),
      sanitizeCsvCell(r.category),
      sanitizeCsvCell(r.phone),
      sanitizeCsvCell(r.teamName || '-'),
      sanitizeCsvCell(r.status),
    ].join(',')
  );

  const blob = new Blob(['\uFEFF' + [headers.join(','), ...rows].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: 'pendaftar-jeumpa-puteh-fest-2027.csv' });
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showAdminSaveFeedback('File CSV pendaftar berhasil diunduh.');
}

/* ========================================================================= */
/* COUNTDOWN & BOOTSTRAP                                                     */
/* ========================================================================= */

function startCountdown() {
  const targetDate = new Date('2027-05-15T08:30:00+07:00').getTime();
  const update = () => {
    const diff = Math.max(0, targetDate - Date.now());
    const setUnit = (id, val) => {
      const node = document.getElementById(id);
      if (node) node.textContent = String(val).padStart(2, '0');
    };
    setUnit('cd-days', Math.floor(diff / (1000 * 60 * 60 * 24)));
    setUnit('cd-hours', Math.floor((diff / (1000 * 60 * 60)) % 24));
    setUnit('cd-minutes', Math.floor((diff / 1000 / 60) % 60));
    setUnit('cd-seconds', Math.floor((diff / 1000) % 60));
  };
  update();
  setInterval(update, 1000);
}

function bindEvents() {
  // Dialog light-dismiss setup
  ['registerModal', 'ticketModal', 'adminModal'].forEach((id) => {
    const dialog = document.getElementById(id);
    if (!dialog) return;
    setupDialogLightDismiss(dialog);
    dialog.querySelector('[data-close-dialog]')?.addEventListener('click', () => dialog.close());
  });

  // Fallback logos
  document.querySelectorAll('.jp-logo-img').forEach(getLogoFallbackHandler);

  // Mobile Menu
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  mobileBtn?.addEventListener('click', () => {
    const isHidden = mobileMenu.classList.toggle('hidden');
    mobileBtn.setAttribute('aria-expanded', String(!isHidden));
  });
  mobileMenu?.querySelectorAll('a, button').forEach((node) => {
    node.addEventListener('click', () => {
      mobileMenu.classList.add('hidden');
      mobileBtn?.setAttribute('aria-expanded', 'false');
    });
  });

  // Modal Triggers
  document.querySelectorAll('[data-open-register]').forEach((btn) => {
    btn.addEventListener('click', () => openRegisterModal());
  });
  document.querySelectorAll('[data-open-ticket]').forEach((btn) => {
    btn.addEventListener('click', () => openTicketModal());
  });
  document.querySelectorAll('[data-open-admin]').forEach((btn) => {
    btn.addEventListener('click', () => openAdminModal());
  });

  // Category Filters
  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.filter || 'all';
      document.querySelectorAll('.filter-btn').forEach((other) => {
        const active = other === btn;
        other.setAttribute('aria-pressed', String(active));
        other.className = active
          ? 'filter-btn active px-4 py-2 rounded-full text-xs sm:text-sm font-semibold theme-bg-mid text-white shadow-sm transition cursor-pointer'
          : 'filter-btn px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-white text-slate-700 border border-stone-200 hover:bg-stone-100 transition cursor-pointer';
      });
      renderCompetitions(cat);
    });
  });

  // Rundown Day Switcher
  [1, 2, 3].forEach((d) => {
    document.getElementById(`dayBtn${d}`)?.addEventListener('click', () => renderSchedule(d));
  });

  // Forms
  document.getElementById('registrationForm')?.addEventListener('submit', handleRegistrationSubmit);
  document.getElementById('ticketForm')?.addEventListener('submit', handleTicketSubmit);

  document.getElementById('copyRegCodeBtn')?.addEventListener('click', async () => {
    const code = state.lastRegRecord?.regCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Kode Registrasi ${code} disalin ke clipboard!`);
    } catch {
      showToast('Salin kode secara manual: ' + code);
    }
  });

  document.getElementById('statusLookupForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('statusQueryInput')?.value || '';
    runStatusLookup(q);
  });

  // Admin Login Forms
  document.getElementById('adminLoginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('adminLoginError');
    const resendBtn = document.getElementById('resendVerifyEmailBtn');
    const submitBtn = document.getElementById('adminLoginSubmitBtn');
    const email = document.getElementById('adminEmailInput').value;
    const password = document.getElementById('adminPasswordInput').value;

    errEl?.classList.add('hidden');
    resendBtn?.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memverifikasi...';

    try {
      await loginAdminWithEmail(email, password);
      showToast('Berhasil masuk sebagai Admin Panitia.');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Login admin gagal.';
        errEl.classList.remove('hidden');
      }
      if (err?.code === 'EMAIL_NOT_VERIFIED') {
        resendBtn?.classList.remove('hidden');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Masuk ke Dashboard';
    }
  });

  document.getElementById('resendVerifyEmailBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('adminEmailInput').value;
    const password = document.getElementById('adminPasswordInput').value;
    const resendBtn = document.getElementById('resendVerifyEmailBtn');
    const errEl = document.getElementById('adminLoginError');
    if (!email || !password) {
      showToast('Isi email dan kata sandi terlebih dahulu.');
      return;
    }

    resendBtn.disabled = true;
    resendBtn.textContent = 'Mengirim email verifikasi...';
    try {
      const res = await requestAdminEmailVerification(email, password);
      if (res.alreadyVerified) {
        resendBtn.classList.add('hidden');
        errEl?.classList.add('hidden');
        showToast('Email sudah terverifikasi! Silakan klik Masuk ke Dashboard.');
      } else {
        showToast(`Link verifikasi dikirim ke ${res.email}. Cek Inbox/Spam lalu klik linknya.`);
      }
    } catch (err) {
      showToast(err.message || 'Gagal mengirim email verifikasi.');
    } finally {
      resendBtn.disabled = false;
      resendBtn.textContent = 'Kirim Link Verifikasi ke Email Ini';
    }
  });

  document.getElementById('adminGoogleLoginBtn')?.addEventListener('click', async () => {
    const errEl = document.getElementById('adminLoginError');
    errEl?.classList.add('hidden');
    try {
      await loginAdminWithGoogle();
      showToast('Berhasil masuk dengan Google Admin.');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Login Google gagal.';
        errEl.classList.remove('hidden');
      }
    }
  });

  document.getElementById('adminLogoutBtn')?.addEventListener('click', async () => {
    await logoutAdminSession();
    document.getElementById('adminModal')?.close();
    showToast('Sesi admin ditutup.');
  });

  document.getElementById('exportCsvBtn')?.addEventListener('click', exportParticipantsCSV);
  document.getElementById('adminSaveBannerClose')?.addEventListener('click', () => {
    document.getElementById('adminSaveBanner')?.classList.add('hidden');
  });

  // Admin Tabs
  document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tabName = btn.dataset.adminTab;
      document.querySelectorAll('.admin-tab-btn').forEach((other) => {
        const active = other === btn;
        other.className = active
          ? 'admin-tab-btn px-4 py-2 rounded-xl text-xs font-bold theme-bg-mid text-white shadow-sm transition cursor-pointer'
          : 'admin-tab-btn px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-emerald-950 transition cursor-pointer';
      });
      document.querySelectorAll('.admin-panel').forEach((panel) => {
        panel.classList.toggle('hidden', panel.id !== `adminPanel-${tabName}`);
      });
    });
  });

  // CMS Content Save
  document.getElementById('cmsContentForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    state.cms.heroBadge = document.getElementById('cmsHeroBadge').value.trim();
    state.cms.heroTitle = document.getElementById('cmsHeroTitle').value.trim();
    state.cms.heroSubtitle = document.getElementById('cmsHeroSubtitle').value.trim();
    state.cms.heroDate = document.getElementById('cmsHeroDate').value.trim();
    state.cms.heroLocation = document.getElementById('cmsHeroLocation').value.trim();
    state.cms.aboutTitle = document.getElementById('cmsAboutTitle').value.trim();
    state.cms.aboutDesc = document.getElementById('cmsAboutDesc').value.trim();
    const annVal = document.getElementById('adminAnnouncementInput').value.trim();
    if (annVal) state.cms.announcement = annVal;
    await persistCmsChanges(
      'Konten landing page berhasil diperbarui!',
      document.getElementById('cmsContentSubmitBtn'),
      'contentSaveStatus'
    );
  });

  // CMS Competition Save
  document.getElementById('cmsCompForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('cmsCompId').value;
    const cat = document.getElementById('cmsCompCategory').value;
    const catLabels = { seni: 'Seni & Budaya', akademik: 'Akademik & Bahasa', kreatif: 'Kreatif & Bazar' };
    const itemObj = {
      id: editId || `comp-${Date.now()}`,
      title: document.getElementById('cmsCompTitle').value.trim(),
      category: cat,
      categoryLabel: catLabels[cat] || 'Kompetisi',
      level: document.getElementById('cmsCompLevel').value.trim(),
      fee: document.getElementById('cmsCompFee').value.trim(),
      quota: document.getElementById('cmsCompQuota').value.trim(),
      desc: document.getElementById('cmsCompDesc').value.trim(),
      icon: cat === 'seni' ? 'sparkles' : cat === 'akademik' ? 'award' : 'palette',
      visible: true,
    };

    if (editId) {
      const idx = state.cms.competitions.findIndex((c) => c.id === editId);
      if (idx !== -1) {
        itemObj.visible = state.cms.competitions[idx].visible;
        state.cms.competitions[idx] = itemObj;
      }
    } else {
      state.cms.competitions.push(itemObj);
    }

    resetCompForm();
    await persistCmsChanges(
      editId ? 'Cabang lomba berhasil diperbarui!' : 'Cabang lomba baru ditambahkan!',
      document.getElementById('cmsCompSubmitBtn')
    );
  });

  document.getElementById('cmsCompCancelEditBtn')?.addEventListener('click', resetCompForm);

  // CMS FAQ Add
  document.getElementById('cmsFaqForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = document.getElementById('cmsFaqQ').value.trim();
    const a = document.getElementById('cmsFaqA').value.trim();
    if (!q || !a) return;
    state.cms.faqs.push({ id: `faq-${Date.now()}`, q, a, visible: true });
    e.currentTarget.reset();
    await persistCmsChanges('Item FAQ baru ditambahkan.', document.getElementById('cmsFaqSubmitBtn'));
  });

  // CMS Theme Presets & Inputs
  document.querySelectorAll('[data-color-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [primaryColor, midColor, accentColor, pageBgColor] = btn.dataset.colorPreset.split(',');
      state.cms.design = {
        ...DEFAULT_CMS.design,
        ...(state.cms.design || {}),
        primaryColor,
        midColor,
        accentColor,
        pageBgColor,
      };
      await persistCmsChanges('Preset palet warna diterapkan!');
    });
  });

  document.getElementById('saveDesignBtn')?.addEventListener('click', async (e) => {
    const d = { ...DEFAULT_CMS.design, ...(state.cms.design || {}) };
    d.primaryColor = sanitizeHexColor(document.getElementById('designPrimaryColor').value, d.primaryColor);
    d.midColor = sanitizeHexColor(document.getElementById('designMidColor').value, d.midColor);
    d.accentColor = sanitizeHexColor(document.getElementById('designAccentColor').value, d.accentColor);
    d.pageBgColor = sanitizeHexColor(document.getElementById('designPageBgColor').value, d.pageBgColor);
    d.heroBgStyle = document.getElementById('designHeroBgStyle').value;
    d.logoSrc = sanitizeImageUrl(document.getElementById('designLogoUrl').value, FALLBACK_LOGO);
    d.heroBgImageUrl = sanitizeImageUrl(document.getElementById('designHeroBgUrl').value, '');
    state.cms.design = d;
    await persistCmsChanges('Pengaturan warna & latar disimpan!', e.currentTarget, 'designSaveStatus');
  });

  document.getElementById('designHeroBgStyle')?.addEventListener('change', (e) => {
    document.getElementById('heroBgImageControls')?.classList.toggle('hidden', e.target.value !== 'image');
  });

  document.getElementById('resetDesignBtn')?.addEventListener('click', async () => {
    state.cms.design = structuredClone(DEFAULT_CMS.design);
    await persistCmsChanges('Desain dikembalikan ke tema standar JP Fest.');
  });

  ['grid-3', 'grid-2', 'list'].forEach((mode) => {
    document.getElementById(`layoutOpt-${mode}`)?.addEventListener('click', async () => {
      state.cms.compLayout = mode;
      await persistCmsChanges('Tata letak cabang lomba diperbarui!');
    });
  });

  document.getElementById('resetLayoutBtn')?.addEventListener('click', async () => {
    state.cms.compLayout = 'grid-3';
    state.cms.sections = structuredClone(DEFAULT_SECTIONS);
    await persistCmsChanges('Urutan seksi dikembalikan ke pengaturan awal.');
  });
}

async function bootstrap() {
  bindEvents();
  applyThemeAndCms();
  renderRememberedCodes();
  startCountdown();

  // Open admin modal directly if user visits #admin
  if (window.location.hash === '#admin') {
    openAdminModal();
  }

  // Fetch public CMS config from Firestore
  state.cms = await fetchPublicCms();
  applyThemeAndCms();

  // Observe Firebase Admin session
  observeAdminAuth(async (user) => {
    if (state.unsubAdminData) {
      state.unsubAdminData();
      state.unsubAdminData = null;
    }

    if (!user) {
      state.adminUser = null;
      state.registrations = [];
      state.tickets = [];
      updateAdminModalView();
      return;
    }

    try {
      await verifyAdminAuthorization(user);
      state.adminUser = user;
      updateAdminModalView();
      state.unsubAdminData = subscribeAdminCollections({
        onRegistrations: (rows) => {
          state.registrations = rows;
          renderAdminStatsAndTable();
        },
        onTickets: (rows) => {
          state.tickets = rows;
          renderAdminStatsAndTable();
        },
        onError: (err) => {
          showToast(`Gagal memuat data admin: ${err.message}`);
        },
      });
    } catch {
      state.adminUser = null;
      updateAdminModalView();
    }
  });
}

document.addEventListener('DOMContentLoaded', bootstrap);
