import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockDriver, type MockDriver } from '../src/mock-driver.js';
import {
  createTestServer,
  driveUntil,
  mount,
  shadow,
  waitForState,
  type TestServer,
} from './helpers.js';

let server: TestServer;
let mock: MockDriver;

beforeEach(() => {
  server = createTestServer();
  vi.stubGlobal('fetch', server.fetch);
  mock = createMockDriver({ autoRun: false, keyboard: false });
});

afterEach(async () => {
  document.body.innerHTML = '';
  mock.dispose();
  vi.unstubAllGlobals();
  await server.close();
});

async function solve(el: HTMLElementTagNameMap['grimix-captcha']): Promise<void> {
  el.start();
  await waitForState(el, 'instruction');
  mock.press('current');
  await driveUntil(el, (ms) => mock.advance(ms), ['success']);
}

/** Submits like a user would and reports whether the page's submit handler ran. */
function trySubmit(form: HTMLFormElement): { submitted: boolean; data: FormData | null } {
  const result: { submitted: boolean; data: FormData | null } = { submitted: false, data: null };
  const onSubmit = (e: Event) => {
    e.preventDefault(); // never navigate in tests
    result.submitted = true;
    result.data = new FormData(form);
  };
  form.addEventListener('submit', onSubmit);
  form.requestSubmit();
  form.removeEventListener('submit', onSubmit);
  return result;
}

describe('form integration without ElementInternals (hidden input fallback)', () => {
  it('has no ElementInternals in this environment', () => {
    const { el } = mount({}, mock);
    expect(el.validity).toBeUndefined();
  });

  it('blocks submit without a token and allows it with one', async () => {
    const { el, form } = mount({ name: 'captcha' }, mock);
    const input = el.querySelector('input[type=hidden]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.name).toBe('captcha');
    expect(input.value).toBe('');
    expect(el.checkValidity()).toBe(false);
    expect(el.validationMessage).toBe('Please solve the Grimix captcha first.');

    expect(trySubmit(form).submitted).toBe(false);

    await solve(el);
    expect(el.checkValidity()).toBe(true);
    const { submitted, data } = trySubmit(form);
    expect(submitted).toBe(true);
    expect(data?.get('captcha')).toBe(el.token);
    expect((await server.verify(el.token!)).success).toBe(true);
  });

  it('uses the default name grimix-token and follows name changes', () => {
    const { el } = mount({}, mock);
    const input = el.querySelector('input[type=hidden]') as HTMLInputElement;
    expect(input.name).toBe('grimix-token');
    el.setAttribute('name', 'other');
    expect(input.name).toBe('other');
  });

  it('form reset resets the widget', async () => {
    const { el, form } = mount({}, mock);
    await solve(el);
    form.reset();
    expect(el.state).toBe('idle');
    expect(el.token).toBeNull();
  });

  it('speedrun mode never blocks the form', () => {
    const { el, form } = mount({ mode: 'speedrun' }, mock);
    expect(el.checkValidity()).toBe(true);
    expect(trySubmit(form).submitted).toBe(true);
  });
});

// ---------- ElementInternals path (happy-dom lacks it, so a minimal polyfill) ----------

interface FakeInternals {
  value: FormData | string | null;
  flags: ValidityStateFlags;
  message: string;
  anchor: HTMLElement | undefined;
}

const internalsByElement = new WeakMap<HTMLElement, FakeInternals>();

function installInternalsPolyfill(): void {
  HTMLElement.prototype.attachInternals = function attachInternals(this: HTMLElement) {
    return createFakeInternals(this);
  };
}

function createFakeInternals(el: HTMLElement): ElementInternals {
  {
    const state: FakeInternals = { value: null, flags: {}, message: '', anchor: undefined };
    internalsByElement.set(el, state);
    const valid = () => !state.flags.customError;
    return {
      setFormValue: (value: FormData | string | null) => {
        state.value = value;
      },
      setValidity: (flags: ValidityStateFlags = {}, message = '', anchor?: HTMLElement) => {
        state.flags = flags;
        state.message = message;
        state.anchor = anchor;
      },
      get form() {
        return el.closest('form');
      },
      get validity() {
        return { valid: valid(), customError: !valid() } as ValidityState;
      },
      get validationMessage() {
        return valid() ? '' : state.message;
      },
      willValidate: true,
      checkValidity: valid,
      reportValidity: () => {
        if (!valid()) state.anchor?.focus();
        return valid();
      },
    } as unknown as ElementInternals;
  }
}

describe('form integration with ElementInternals', () => {
  beforeAll(installInternalsPolyfill);
  afterAll(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).attachInternals;
  });

  it('is form-associated', () => {
    const ctor = customElements.get('grimix-captcha') as unknown as { formAssociated?: boolean };
    expect(ctor.formAssociated).toBe(true);
  });

  it('sets a custom validity error until a token exists, then the form value', async () => {
    const { el } = mount({ lang: 'de' }, mock);
    const internals = internalsByElement.get(el)!;
    expect(internals).toBeDefined();
    expect(el.querySelector('input[type=hidden]')).toBeNull();
    expect(internals.flags.customError).toBe(true);
    expect(internals.message).toBe('Bitte löse zuerst das Grimix-Captcha.');
    expect(internals.value).toBeNull();
    // The validation anchor lives inside the shadow root (focus target for reportValidity).
    expect(internals.anchor && shadow(el).contains(internals.anchor)).toBe(true);
    expect(el.checkValidity()).toBe(false);
    expect(el.reportValidity()).toBe(false);

    await solve(el);
    expect(internals.value).toBeInstanceOf(FormData);
    expect((internals.value as FormData).get('grimix-token')).toBe(el.token);
    expect(internals.flags.customError).toBeFalsy();
    expect(el.checkValidity()).toBe(true);
    expect(el.validationMessage).toBe('');
  });

  it('reset() clears the form value and blocks again', async () => {
    const { el } = mount({}, mock);
    await solve(el);
    el.reset();
    const internals = internalsByElement.get(el)!;
    expect(internals.value).toBeNull();
    expect(internals.flags.customError).toBe(true);
  });
});
