(() => {
    const lumi = document.querySelector('[data-lumi]');
    if (!lumi) return;

    const launcher = lumi.querySelector('.lumi-launch');
    const panel = lumi.querySelector('.lumi-panel');
    const log = lumi.querySelector('.lumi-messages');
    const form = lumi.querySelector('form');
    const input = form.elements.message;
    const context = [];
    let selectedIds = [];
    let discussedIds = [];
    let orderReference = '';
    let awaitingCoupon = false;
    let pending = false;

    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    function link(label, url) {
        const anchor = element('a', label);
        anchor.href = url;
        return anchor;
    }

    function toggle(open) {
        panel.hidden = !open;
        launcher.setAttribute('aria-expanded', String(open));
        (open ? input : launcher).focus();
    }

    function scrollToLatest() {
        log.scrollTop = log.scrollHeight;
    }

    async function post(url, values) {
        addAntiForgeryToken(values);
        const response = await fetch(url, {
            method: 'POST',
            body: new URLSearchParams(values),
            credentials: 'same-origin'
        });
        if (!response.ok) throw new Error('Request failed');
        return response.json();
    }

    function updateStoreCounters(result) {
        const badge = document.querySelector(AjaxCart.topcartselector || '.cart-qty');
        const wishlist = document.querySelector(AjaxCart.topwishlistselector || '.wishlist-qty');
        const flyout = document.querySelector(AjaxCart.flyoutcartselector || '#flyout-cart');
        if (badge && result.updatetopcartsectionhtml) badge.innerHTML = result.updatetopcartsectionhtml;
        if (wishlist && result.updatetopwishlistsectionhtml) wishlist.innerHTML = result.updatetopwishlistsectionhtml;
        if (flyout && result.updateflyoutcartsectionhtml) flyout.innerHTML = result.updateflyoutcartsectionhtml;
    }

    async function executeShoppingAction(action, arabic, container) {
        const status = element('p');
        status.setAttribute('role', 'status');
        container.append(status);
        const wishlistAction = action.operation === 'wishlist' || action.operation === 'move';
        const destination = wishlistAction ? lumi.dataset.wishlist : lumi.dataset.cart;
        const reviewLabel = wishlistAction ? (arabic ? 'افتحي قائمة الأمنيات' : 'View Wishlist')
            : (arabic ? 'راجعي السلة' : 'Review cart');
        let savedBeforeRemoval = false;

        try {
            const result = await post(action.url, {});
            const redirectedToDestination = result.redirect &&
                new URL(result.redirect, location.href).href === new URL(destination, location.href).href;
            if (result.redirect && !redirectedToDestination) {
                status.textContent = arabic ? 'افتحي صفحة المنتج لإكمال الخيارات أو الكمية.' : 'Open the product page to finish choosing its options or quantity.';
                container.append(link(action.name, action.productUrl));
                return false;
            }
            if (!result.success && !redirectedToDestination) {
                status.textContent = Array.isArray(result.message) ? result.message.join(' ') : result.message;
                return false;
            }
            updateStoreCounters(result);

            if (action.operation === 'move') {
                savedBeforeRemoval = true;
                const removed = await post(action.removeUrl, {});
                if (!removed.success) {
                    status.textContent = arabic ? 'انحفظ المنتج بالـWishlist، بس ما انشال من السلة.' : 'Saved to your Wishlist. The item could not be removed from your cart.';
                    container.append(link(reviewLabel, destination), link(arabic ? 'راجعي السلة' : 'Review cart', lumi.dataset.cart));
                    return false;
                }
                updateStoreCounters(removed);
            }

            const confirmations = {
                cart: arabic ? 'انضاف للسلة' : 'Added to your cart',
                wishlist: arabic ? 'انضاف للـWishlist' : 'Saved to your Wishlist',
                remove: arabic ? 'انشال من السلة' : 'Removed from your cart',
                move: arabic ? 'انتقل من السلة للـWishlist' : 'Moved from your cart to your Wishlist'
            };
            status.textContent = confirmations[action.operation] + ': ' + (action.operation === 'cart' ? action.quantity + ' × ' : '') + action.name + '.';
            container.append(link(reviewLabel, destination));
            return true;
        } catch {
            status.textContent = savedBeforeRemoval
                ? (arabic ? 'انحفظ بالـWishlist. راجعي السلة لتتأكدي من الإزالة.' : 'Saved to your Wishlist. Check your cart to verify removal.')
                : (arabic ? 'تعذّر الاتصال. راجعي النتيجة قبل إعادة المحاولة.' : 'Connection interrupted. Check the result before trying again.');
            container.append(link(reviewLabel, destination));
            return false;
        }
    }

    function renderProduct(product, arabic) {
        const card = element('article', null, 'lumi-product');
        const picture = link('', product.url);
        picture.setAttribute('aria-label', product.name);
        if (product.image) {
            const image = element('img');
            image.src = product.image;
            image.alt = '';
            image.loading = 'lazy';
            picture.append(image);
        }
        const details = element('div');
        const meta = element('p', [product.price, product.stock].filter(Boolean).join(' · '));
        const actions = element('div', null, 'lumi-actions');
        details.append(link(product.name, product.url), meta);
        if (product.description) {
            const description = element('p', product.description, 'lumi-product-description');
            description.dir = 'auto';
            details.append(description);
        }
        if (product.categoryPath?.length) {
            const path = element('p', arabic ? 'بتلاقيه في ' : 'Find it in ', 'lumi-category-path');
            product.categoryPath.forEach((category, index) => {
                if (index > 0) path.append(' → ');
                path.append(link(category.label, category.url));
            });
            details.append(path);
        }
        details.append(actions);
        card.append(picture, details);

        if (!product.addUrl) return card;
        const add = element('button', arabic ? 'أضف للسلة' : 'Add to cart');
        add.type = 'button';
        actions.append(add);
        add.addEventListener('click', async () => {
            add.disabled = true;
            const outcome = await executeShoppingAction({ name: product.name, quantity: 1, productUrl: product.url, url: product.addUrl, operation: 'cart' }, arabic, actions);
            if (outcome) add.remove();
            else add.disabled = false;
            scrollToLatest();
        });
        return card;
    }

    async function send(message) {
        if (pending || !message) return;
        const arabic = /[\u0600-\u06ff]/.test(message);
        pending = true;
        form.querySelector('button').disabled = true;
        input.value = '';
        const user = element('p', message, 'lumi-user');
        user.dir = 'auto';
        const reply = element('div', arabic ? 'لحظة…' : 'One moment…', 'lumi-reply');
        reply.dir = 'auto';
        log.append(user, reply);
        scrollToLatest();
        try {
            const result = await post(lumi.dataset.chat, {
                message,
                context: context.join('\n').slice(-1500),
                selectedIds: selectedIds.join(','),
                discussedIds: discussedIds.join(','),
                orderReference,
                awaitingCoupon
            });
            reply.textContent = '';
            if (result.orderReference) orderReference = result.orderReference;
            awaitingCoupon = Boolean(result.awaitingCoupon);
            if (result.couponAction) {
                const coupon = result.couponAction;
                const confirmation = await post(coupon.url, { code: coupon.code });
                reply.append(element('p', (confirmation.messages || []).join(' ')));
                const actions = element('div', null, 'lumi-actions');
                actions.append(link(arabic ? 'راجعي السلة والخصم' : 'Review cart and discount', lumi.dataset.cart));
                reply.append(actions);
                return;
            }
            if (result.text) reply.append(element('p', result.text));
            for (const action of result.cartActions || []) {
                const actions = element('div', null, 'lumi-actions');
                reply.append(actions);
                await executeShoppingAction(action, arabic, actions);
            }
            for (const product of result.products || []) reply.append(renderProduct(product, arabic));
            const links = element('div', null, 'lumi-actions');
            for (const item of result.links || []) {
                const url = item.url || item.Url;
                if (url) links.append(link(item.label || item.Label, url));
            }
            if (links.childElementCount) reply.append(links);
            if (result.products?.length) {
                selectedIds = result.products.map(product => product.id);
                discussedIds = [...discussedIds.filter(id => !selectedIds.includes(id)), ...selectedIds].slice(-6);
            }
            if (result.products) {
                context.push(message);
                if (context.length > 3) context.shift();
            }
        } catch {
            reply.textContent = arabic ? 'تعذّر تحميل الرد. جرّبي مرة ثانية.' : 'I couldn’t load a reply. Please try again.';
            input.value = message;
        } finally {
            pending = false;
            form.querySelector('button').disabled = false;
            log.scrollTop = Math.max(0, reply.offsetTop - log.offsetTop);
        }
    }

    launcher.addEventListener('click', () => toggle(panel.hidden));
    panel.querySelector('.lumi-close').addEventListener('click', () => toggle(false));
    panel.addEventListener('keydown', event => {
        if (event.key === 'Escape') toggle(false);
    });
    for (const prompt of log.querySelectorAll('[data-prompt]'))
        prompt.addEventListener('click', () => send(prompt.dataset.prompt));
    form.addEventListener('submit', event => {
        event.preventDefault();
        send(input.value.trim());
    });
})();
