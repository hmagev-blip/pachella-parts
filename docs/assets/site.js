(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const baseURL = new URL('../', document.currentScript.src);
  const placeholder = new URL('images/placeholder.svg', baseURL).href;
  const state = {
    products: [], settings: {}, loaded: false, category: '', search: '', sort: 'newest',
    availableOnly: false, currentProduct: null, photoIndex: 0, previousFocus: null,
    toastTimer: null, loading: false,
  };
  const dialog = $('product-dialog');
  const statuses = { available: 'В наличии', reserved: 'В резерве', sold: 'Продано' };
  const icons = {
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z"/>',
    telegram: '<path d="m21.5 3.4-3.4 16c-.3 1.1-1 1.4-1.9.8l-5.2-3.8-2.5 2.4c-.3.3-.5.5-1 .5l.4-5.3 9.6-8.7c.4-.4-.1-.6-.6-.3L5 12.4 0 10.8c-1.1-.3-1.1-1.1.3-1.6L20 1.6c.9-.3 1.8.2 1.5 1.8Z" transform="translate(1 1) scale(.94)"/>',
    whatsapp: '<path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.5L3 20.5l1.3-4.7a8.5 8.5 0 1 1 16.2-4.2Z"/><path d="M8.4 7.4c-.8 0-1.1.8-1.1 1.4 0 2.6 3.9 6.5 6.5 6.5.6 0 1.5-.4 1.5-1.1v-1l-2.1-1-.8.8a7.4 7.4 0 0 1-2.5-2.5l.8-.8-1-2.3H8.4Z"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
    camera: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
    box: '<path d="m3 7 9-5 9 5v10l-9 5-9-5V7Z"/><path d="m3 7 9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
  };

  function icon(name, size = 20) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    element.setAttribute('viewBox', '0 0 24 24');
    element.setAttribute('width', size);
    element.setAttribute('height', size);
    element.setAttribute('aria-hidden', 'true');
    if (name === 'telegram') element.classList.add('telegram-icon');
    element.innerHTML = icons[name] || icons.box; // Only fixed, trusted icons.
    return element;
  }

  function element(tag, className, text) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (text !== undefined) result.textContent = String(text);
    return result;
  }

  function text(value) { return typeof value === 'string' ? value.trim() : ''; }
  function numberLabel(id) { return `№ ${String(id).padStart(6, '0')}`; }
  function priceLabel(price) {
    return typeof price === 'number' && Number.isFinite(price) && price >= 0
      ? new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(price)
      : 'Цена по запросу';
  }
  function plural(count) {
    const last = count % 10; const hundred = count % 100;
    if (last === 1 && hundred !== 11) return 'деталь';
    if (last >= 2 && last <= 4 && (hundred < 12 || hundred > 14)) return 'детали';
    return 'деталей';
  }
  function normalize(value) {
    return String(value ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/[№#]/g, '').trim();
  }

  function imageSource(source) {
    if (typeof source !== 'string' || !/^images\/[a-zA-Z0-9_\-./]+$/.test(source) || source.split('/').includes('..')) return placeholder;
    return new URL(source, baseURL).href;
  }
  function image(source, alt, { lazy = true, width = 960, height = 720 } = {}) {
    const img = document.createElement('img');
    img.src = imageSource(source);
    img.alt = alt || '';
    img.width = Number.isFinite(width) && width > 0 ? width : 960;
    img.height = Number.isFinite(height) && height > 0 ? height : 720;
    img.decoding = 'async';
    if (lazy) img.loading = 'lazy';
    img.addEventListener('error', () => {
      if (img.src !== placeholder) img.src = placeholder;
    });
    return img;
  }
  function guardImage(img) {
    img.addEventListener('error', () => { if (img.src !== placeholder) img.src = placeholder; });
  }
  guardImage($('gallery-image'));

  function validPhone(value) {
    const raw = text(value);
    if (!raw || !/^[+\d\s()\-.]+$/.test(raw)) return '';
    const digits = raw.replace(/\D/g, '');
    return digits.length >= 6 && digits.length <= 16 ? `${raw.startsWith('+') ? '+' : ''}${digits}` : '';
  }
  function telegramURL(value) {
    const raw = text(value);
    if (!raw) return '';
    if (/^@?[A-Za-z][A-Za-z0-9_]{3,31}$/.test(raw)) return `https://t.me/${raw.replace(/^@/, '')}`;
    try {
      const url = new URL(raw);
      if (url.protocol !== 'https:' || !['t.me', 'telegram.me', 'www.t.me'].includes(url.hostname) || url.username || url.password || url.port) return '';
      if (!/^\/[A-Za-z][A-Za-z0-9_]{3,31}\/?$/.test(url.pathname)) return '';
      return `https://t.me/${url.pathname.replace(/^\/|\/$/g, '')}`;
    } catch { return ''; }
  }
  function whatsappURL(value, product) {
    const raw = text(value);
    let number = '';
    if (/^[+\d\s()\-.]+$/.test(raw)) number = raw.replace(/\D/g, '');
    else {
      try {
        const url = new URL(raw);
        if (url.protocol === 'https:' && ['wa.me', 'www.wa.me'].includes(url.hostname) && !url.username && !url.password && !url.port && /^\/\d+\/?$/.test(url.pathname)) number = url.pathname.replace(/\//g, '');
      } catch { /* Invalid settings are never turned into active links. */ }
    }
    if (!/^\d{6,16}$/.test(number)) return '';
    const url = new URL(`https://wa.me/${number}`);
    if (product) url.searchParams.set('text', `Здравствуйте! Интересует ${numberLabel(product.id)}: ${product.title}.`);
    return url.href;
  }
  function contacts(product) {
    const s = state.settings; const result = [];
    const phone = validPhone(s.phone);
    if (phone) result.push({ kind: 'phone', label: 'Позвонить', display: text(s.phone), href: `tel:${phone}` });
    const telegram = telegramURL(s.telegram);
    if (telegram) result.push({ kind: 'telegram', label: 'Telegram', display: 'Telegram', href: telegram });
    const whatsapp = whatsappURL(s.whatsapp, product);
    if (whatsapp) result.push({ kind: 'whatsapp', label: 'WhatsApp', display: 'WhatsApp', href: whatsapp });
    const email = text(s.email);
    if (/^[^\s@?#<>]+@[^\s@?#<>]+\.[^\s@?#<>]+$/.test(email) && email.length < 255) {
      result.push({ kind: 'email', label: 'Написать письмо', display: email, href: `mailto:${email}${product ? `?subject=${encodeURIComponent(`${numberLabel(product.id)} — ${product.title}`)}` : ''}` });
    }
    return result;
  }
  function contactLink(contact, className, showLabel = true) {
    const link = element('a', className);
    link.href = contact.href; link.dataset.channel = contact.kind;
    link.setAttribute('aria-label', contact.kind === 'phone' ? `Позвонить ${contact.display}` : contact.label);
    if (contact.href.startsWith('https:')) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    link.append(icon(contact.kind, 19));
    if (showLabel) link.append(element('span', '', contact.label));
    return link;
  }

  function applySettings() {
    const s = state.settings;
    const brand = text(s.brand) || 'Pachella Parts';
    document.querySelectorAll('[data-brand]').forEach((node) => { node.textContent = brand; });
    document.querySelectorAll('[data-tagline]').forEach((node) => { node.textContent = text(s.tagline) || 'Каталог автозапчастей'; });
    document.querySelector('.brand').setAttribute('aria-label', `${brand} — главная страница`);
    document.title = `${brand} — каталог автозапчастей`;
    $('copyright').textContent = `© ${new Date().getFullYear()} ${brand}`;

    const links = contacts();
    const phone = links.find((item) => item.kind === 'phone');
    const header = $('header-contacts');
    header.replaceChildren();
    if (phone) {
      const group = element('div', 'header-phone-group');
      const link = element('a', 'header-phone', phone.display);
      link.href = phone.href; link.dataset.channel = 'phone';
      link.setAttribute('aria-label', `Позвонить ${phone.display}`);
      group.append(link);
      const meta = [text(s.city), text(s.hours)].filter(Boolean).join(' · ');
      if (meta) group.append(element('span', 'header-meta', meta));
      header.append(group);
    } else if (links.length) {
      const group = element('div', 'header-phone-group');
      group.append(element('span', 'header-phone', 'Связаться с нами'));
      if (text(s.city)) group.append(element('span', 'header-meta', text(s.city)));
      header.append(group);
    }
    const social = links.filter((item) => item.kind !== 'phone');
    if (social.length) {
      const group = element('div', 'header-socials');
      social.forEach((link) => group.append(contactLink(link, 'social-link', false)));
      header.append(group);
    }
    if (!links.length) header.append(element('div', 'contact-placeholder', 'Контакты появятся здесь'));

    const footerActions = $('footer-contact-actions');
    footerActions.replaceChildren();
    links.slice(0, 2).forEach((link, index) => footerActions.append(contactLink(link, `button ${index === 0 ? 'button-accent' : 'button-outline'}`)));
    $('contact-description').textContent = links.length
      ? 'Свяжитесь с нами и назовите номер карточки — так будет проще уточнить все детали.'
      : 'Откройте карточку, чтобы изучить фотографии и описание. Контакты продавца появятся здесь после заполнения каталога.';
    const footer = $('footer-details');
    footer.replaceChildren();
    [text(s.city), text(s.address), text(s.hours)].filter(Boolean).forEach((value) => footer.append(element('span', '', value)));

  }

  function renderCategories() {
    const target = $('category-filters');
    const categories = [...new Set(state.products.map((product) => product.category).filter(Boolean))];
    const all = element('button', 'category-chip', 'Все детали');
    all.type = 'button'; all.dataset.category = '';
    target.replaceChildren(all);
    categories.forEach((category) => {
      const chip = element('button', 'category-chip', category);
      chip.type = 'button'; chip.dataset.category = category;
      target.append(chip);
    });
    updateCategoryStates();
  }
  function updateCategoryStates() {
    $('category-filters').querySelectorAll('button').forEach((button) => {
      const active = button.dataset.category === state.category;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function productCard(product) {
    const card = element('article', `product-card${product.status === 'sold' ? ' is-sold' : ''}`);
    const link = element('a', 'card-open');
    link.href = `#part-${product.id}`;
    link.dataset.productId = product.id;
    link.setAttribute('aria-label', `${product.title}, ${numberLabel(product.id)}. Подробнее`);
    const media = element('div', 'card-media');
    const first = product.images[0];
    media.append(image(first?.src, first?.alt || product.title, { width: first?.width, height: first?.height }));
    media.append(element('span', 'card-number', numberLabel(product.id)));
    if (product.images.length > 1) {
      const counter = element('span', 'card-photo-count');
      counter.setAttribute('aria-label', `${product.images.length} фото`);
      counter.append(icon('camera', 14), document.createTextNode(product.images.length));
      media.append(counter);
    }
    if (product.status !== 'available') media.append(element('span', `card-status${product.status === 'sold' ? ' is-sold' : ''}`, statuses[product.status]));
    const content = element('div', 'card-content');
    const meta = element('div', 'card-meta');
    meta.append(element('span', 'card-category', product.category));
    if (product.condition) meta.append(element('span', 'card-condition', product.condition));
    content.append(meta, element('h3', 'card-title', product.title), element('p', 'card-summary', product.summary));
    const footer = element('div', 'card-footer');
    footer.append(element('span', `card-price${product.price === null ? ' is-request' : ''}`, priceLabel(product.price)));
    const expand = element('span', 'card-expand');
    expand.setAttribute('aria-hidden', 'true');
    expand.append(icon('plus', 16));
    footer.append(expand); content.append(footer);
    link.append(media, content); card.append(link);
    return card;
  }

  function showMessage(title, description, actionLabel, callback, iconName = 'search') {
    const message = $('catalog-message');
    message.replaceChildren();
    const visual = element('span', 'message-icon'); visual.append(icon(iconName, 24));
    message.append(visual, element('h3', '', title), element('p', '', description));
    if (actionLabel && callback) {
      const button = element('button', 'button button-dark', actionLabel);
      button.type = 'button'; button.addEventListener('click', callback); message.append(button);
    }
    message.hidden = false;
  }

  function filterProducts() {
    if (!state.loaded) return;
    const query = normalize(state.search);
    const words = query.split(/\s+/).filter(Boolean);
    const queryNumber = /^\d+$/.test(query) ? Number(query) : null;
    const filtered = state.products.filter((product) => {
      if (state.category && product.category !== state.category) return false;
      if (state.availableOnly && product.status !== 'available') return false;
      if (!words.length) return true;
      if (queryNumber !== null && product.id === queryNumber) return true;
      const haystack = normalize([product.id, String(product.id).padStart(6, '0'), product.title, product.summary, product.brand, product.model, product.category, product.partNumber].join(' '));
      return words.every((word) => haystack.includes(word));
    });
    filtered.sort((a, b) => {
      if (state.sort === 'oldest') return a.id - b.id;
      if (state.sort.startsWith('price-')) {
        if (a.price === null && b.price === null) return b.id - a.id;
        if (a.price === null) return 1;
        if (b.price === null) return -1;
        return (state.sort === 'price-asc' ? a.price - b.price : b.price - a.price) || b.id - a.id;
      }
      return b.id - a.id;
    });
    const fragment = document.createDocumentFragment();
    filtered.forEach((product) => fragment.append(productCard(product)));
    $('product-grid').replaceChildren(fragment);
    $('product-grid').setAttribute('aria-busy', 'false');
    $('catalog-count').textContent = `${filtered.length} ${plural(filtered.length)}${filtered.length !== state.products.length ? ` из ${state.products.length}` : ''}`;
    $('catalog-message').hidden = true;
    $('clear-search').hidden = !state.search;
    updateCategoryStates();
    if (!filtered.length) {
      if (!state.products.length) showMessage('Каталог скоро пополнится', 'Здесь появятся фотографии и описания автозапчастей. Контакты для связи находятся в шапке сайта.', '', null, 'box');
      else showMessage('Пока ничего не нашли', 'Попробуйте другое название, артикул или номер карточки. Можно также сбросить фильтры.', 'Сбросить фильтры', resetFilters);
    }
  }

  function resetFilters() {
    state.search = ''; state.category = ''; state.availableOnly = false;
    $('catalog-search').value = ''; $('available-only').checked = false;
    filterProducts(); $('catalog-search').focus({ preventScroll: true });
  }

  function galleryImages() {
    const product = state.currentProduct;
    if (!product) return [];
    return product.images.length ? product.images : [{ src: 'images/placeholder.svg', alt: product.title }];
  }
  function changePhoto(index) {
    const photos = galleryImages();
    if (!photos.length) return;
    state.photoIndex = (index + photos.length) % photos.length;
    const photo = photos[state.photoIndex];
    $('gallery-image').src = imageSource(photo.src);
    $('gallery-image').alt = photo.alt || `${state.currentProduct.title}, фото ${state.photoIndex + 1}`;
    $('gallery-counter').textContent = `${state.photoIndex + 1} / ${photos.length}`;
    $('gallery-thumbnails').querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === state.photoIndex)));
  }
  function renderGallery() {
    const photos = galleryImages();
    const thumbnails = $('gallery-thumbnails');
    thumbnails.replaceChildren();
    photos.forEach((photo, index) => {
      const button = element('button', 'thumbnail-button');
      button.type = 'button'; button.dataset.photoIndex = index;
      button.setAttribute('aria-label', `Фото ${index + 1} из ${photos.length}`);
      button.setAttribute('aria-pressed', String(index === 0));
      button.append(image(photo.src, '', { width: 144, height: 120 }));
      thumbnails.append(button);
    });
    $('gallery-prev').hidden = photos.length < 2; $('gallery-next').hidden = photos.length < 2;
    thumbnails.hidden = photos.length < 2;
    changePhoto(0);
  }

  function openProduct(id, trigger) {
    const product = state.products.find((item) => item.id === id);
    if (!product) {
      closeDialogOnly();
      history.replaceState(null, '', `${location.pathname}${location.search}`);
      showToast('Эта карточка удалена или пока недоступна.');
      return;
    }
    if (dialog.open && state.currentProduct?.id === id) return;
    if (!dialog.open) state.previousFocus = trigger || document.activeElement;
    state.currentProduct = product;
    $('detail-number').textContent = numberLabel(id);
    $('detail-title').textContent = product.title;
    $('detail-category').textContent = product.category;
    $('detail-status').textContent = statuses[product.status];
    $('detail-status').className = `status-badge${product.status === 'available' ? '' : ` is-${product.status}`}`;
    $('detail-summary').textContent = product.summary;
    $('detail-price').textContent = priceLabel(product.price);
    $('detail-price').classList.toggle('is-request', product.price === null);
    $('detail-description').textContent = product.description || product.summary;
    const specifications = $('detail-specs');
    specifications.replaceChildren();
    [['Марка', product.brand], ['Модель', product.model], ['Состояние', product.condition], ['Артикул', product.partNumber]].forEach(([label, value]) => {
      if (value) specifications.append(element('dt', '', label), element('dd', '', value));
    });
    specifications.hidden = specifications.children.length === 0;
    const links = contacts(product);
    $('detail-contact-note').textContent = links.length
      ? `При обращении назовите ${numberLabel(id)}. Уточним наличие, совместимость и способ получения.`
      : `Номер этой карточки — ${numberLabel(id)}. Контакты продавца пока не указаны.`;
    const contactActions = $('detail-contact-actions');
    contactActions.replaceChildren();
    links.forEach((link, index) => contactActions.append(contactLink(link, `button ${index === 0 ? 'button-accent' : 'button-outline'}`)));
    renderGallery();
    document.title = `${product.title} · ${numberLabel(id)} — ${text(state.settings.brand) || 'Pachella Parts'}`;
    if (!dialog.open) {
      document.body.classList.add('dialog-open');
      dialog.showModal();
    }
    window.catalogView?.(product, dialog); dialog.scrollTop = 0;
    $('close-dialog').focus({ preventScroll: true });
  }

  function closeDialogOnly() {
    if (dialog.open) dialog.close();
    document.body.classList.remove('dialog-open');
    state.currentProduct = null; window.catalogView?.(null);
    document.title = `${text(state.settings.brand) || 'Pachella Parts'} — каталог автозапчастей`;
    if (state.previousFocus instanceof HTMLElement && state.previousFocus.isConnected) state.previousFocus.focus({ preventScroll: true });
    state.previousFocus = null;
  }
  function closeProduct() {
    closeDialogOnly();
    if (/^#part-\d+$/.test(location.hash)) {
      if (history.state?.catalogModal === true) history.back();
      else history.replaceState(null, '', `${location.pathname}${location.search}`);
    }
  }
  function handleRoute() {
    if (!state.loaded) return;
    const match = location.hash.match(/^#part-(\d+)$/);
    if (match) openProduct(Number(match[1]));
    else if (dialog.open) closeDialogOnly();
  }

  function showToast(message) {
    const toast = $('toast');
    clearTimeout(state.toastTimer);
    // Dialogs are in the browser's top layer, so keep feedback inside the open dialog.
    (dialog.open ? dialog : document.body).append(toast);
    toast.textContent = message;
    toast.classList.add('is-visible');
    state.toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3500);
  }
  async function copyProductLink() {
    if (!state.currentProduct) return;
    const url = new URL(location.href); url.hash = `part-${state.currentProduct.id}`;
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) await navigator.clipboard.writeText(url.href);
      else {
        const field = element('textarea');
        field.value = url.href; field.readOnly = true;
        field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
        dialog.append(field); field.focus(); field.select();
        const copied = document.execCommand('copy'); field.remove();
        $('copy-product-link').focus({ preventScroll: true });
        if (!copied) throw new Error('clipboard');
      }
      showToast('Ссылка на карточку скопирована');
    } catch {
      showToast('Не удалось скопировать. Скопируйте ссылку из адресной строки.');
    }
  }

  async function loadCatalog() {
    if (state.loading) return;
    state.loading = true; $('catalog-message').hidden = true;
    $('product-grid').setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(new URL('data/catalog.json', baseURL), { cache: 'no-cache', signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const catalog = await response.json();
      if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.products)) throw new Error('Unsupported catalog');
      state.settings = catalog.settings && typeof catalog.settings === 'object' ? catalog.settings : {};
      const ids = new Set();
      state.products = catalog.products.filter((product) => {
        if (!product || !Number.isSafeInteger(product.id) || product.id < 1 || ids.has(product.id) || !text(product.title)) return false;
        ids.add(product.id); return true;
      }).map((product) => ({
        ...product, title: text(product.title), summary: text(product.summary), description: text(product.description),
        brand: text(product.brand), model: text(product.model), category: text(product.category) || 'Другое',
        condition: text(product.condition), partNumber: text(product.partNumber),
        status: Object.hasOwn(statuses, product.status) ? product.status : 'available',
        price: typeof product.price === 'number' && Number.isFinite(product.price) && product.price >= 0 ? product.price : null,
        images: Array.isArray(product.images) ? product.images.filter((photo) => photo && typeof photo.src === 'string') : [],
      }));
      state.loaded = true; applySettings(); renderCategories(); filterProducts(); handleRoute();
    } catch {
      $('product-grid').replaceChildren();
      $('catalog-count').textContent = 'Каталог недоступен';
      $('product-grid').setAttribute('aria-busy', 'false');
      const description = location.protocol === 'file:'
        ? 'Откройте проект через локальную панель управления или загрузите папку сайта на хостинг. При открытии HTML как файла браузер блокирует загрузку каталога.'
        : 'Не удалось загрузить список деталей. Проверьте соединение и попробуйте ещё раз.';
      showMessage('Не удалось открыть каталог', description, 'Попробовать снова', loadCatalog);
    } finally { clearTimeout(timeout); state.loading = false; }
  }

  $('catalog-search').addEventListener('input', (event) => { state.search = event.target.value; filterProducts(); });
  $('clear-search').addEventListener('click', () => { state.search = ''; $('catalog-search').value = ''; filterProducts(); $('catalog-search').focus(); });
  $('catalog-sort').addEventListener('change', (event) => { state.sort = event.target.value; filterProducts(); });
  $('available-only').addEventListener('change', (event) => { state.availableOnly = event.target.checked; filterProducts(); });
  $('category-filters').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-category]');
    if (!button) return; state.category = button.dataset.category; filterProducts();
  });
  $('product-grid').addEventListener('click', (event) => {
    const link = event.target.closest('a[data-product-id]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const id = Number(link.dataset.productId);
    if (location.hash !== `#part-${id}`) history.pushState({ catalogModal: true }, '', `#part-${id}`);
    openProduct(id, link);
  });
  $('gallery-thumbnails').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-photo-index]');
    if (button) changePhoto(Number(button.dataset.photoIndex));
  });
  $('gallery-prev').addEventListener('click', () => changePhoto(state.photoIndex - 1));
  $('gallery-next').addEventListener('click', () => changePhoto(state.photoIndex + 1));
  $('close-dialog').addEventListener('click', closeProduct);
  $('copy-product-link').addEventListener('click', copyProductLink);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeProduct(); });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeProduct();
  });
  dialog.addEventListener('keydown', (event) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); changePhoto(state.photoIndex - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); changePhoto(state.photoIndex + 1); }
  });
  window.addEventListener('popstate', handleRoute);
  window.addEventListener('hashchange', handleRoute);
  loadCatalog();
})();


