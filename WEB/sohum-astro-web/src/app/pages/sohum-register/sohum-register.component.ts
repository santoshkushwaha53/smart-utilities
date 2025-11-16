import { Component, OnInit, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared/sky-fx/sky-fx.component';
import { AuthService } from '../../services/auth.service';

type ChatFrom = 'bot' | 'user';

interface ChatMessage {
  from: ChatFrom;
  text: string;          // used for normal messages
  kind?: 'password' | 'normal';

  // for password messages only:
  textPlain?: string;    // escaped plain text
  textMasked?: string;   // escaped "*****"
  reveal?: boolean;      // true = show plain, false = masked
}


type Step =
  | 'intro'
  | 'chooseMethod'
  | 'askEmail'
  | 'askPassword'
  | 'askConfirm'
  | 'registering'
  | 'done';

@Component({
  standalone: true,
  selector: 'app-register',
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    SkyLayerComponent,
    SkyFxLayerComponent,
  ],
  templateUrl: './sohum-register.component.html',
  styleUrls: ['./sohum-register.component.scss'],
})
export class RegisterComponent implements OnInit {
  @ViewChild('scrollPane') scrollPane!: ElementRef<HTMLDivElement>;

  messages: ChatMessage[] = [];
  step: Step = 'intro';
  // NEW: password visibility
  showPassword = false;
  currentInput = '';
  loading = false;          // true when hitting API
  isTyping = false;         // shows “SohumAstroAI is typing…”

  // email/password captured through the flow
  private email: string | null = null;
  private password: string | null = null;

  constructor(
    private router: Router,
    private auth: AuthService
  ) {}

  async ngOnInit() {
    // play scripted intro like ChatGPT
    await this.playIntroScript();
    this.step = 'chooseMethod';
  }
togglePassword() {
    this.showPassword = !this.showPassword;
  }
  
  /* ───────────── INTRO SEQUENCE ───────────── */

  private async playIntroScript() {
    const lines: string[] = [
      `Hi, I’m <strong>Sohum 🤖✨</strong>.`,
      `I’m your cosmic concierge for <strong>SohumAstroAI</strong> – I’ll set up your account so your horoscopes, tarot and AI chats stay in sync across devices.`,
      `You can sign up using your <strong>email</strong>, or continue with <strong>Google</strong> or <strong>Facebook</strong>.<br/>Which do you prefer?`,
    ];

    for (const line of lines) {
      await this.botType(line, 700);
    }
  }

  /** Shows typing for a bit, then pushes a bot message */
  private botType(text: string, delay = 600): Promise<void> {
    this.isTyping = true;
    this.scrollSoon();

    return new Promise(resolve => {
      setTimeout(() => {
        this.messages.push({ from: 'bot', text });
        this.isTyping = false;
        this.scrollSoon();
        resolve();
      }, delay);
    });
  }

  private scrollSoon() {
    setTimeout(() => {
      if (!this.scrollPane) return;
      const el = this.scrollPane.nativeElement;
      el.scrollTop = el.scrollHeight;
    }, 10);
  }

   escapeHtml(v: string): string {
    return v
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /* ───────────── BUTTON CHOICES ───────────── */

  async chooseEmail() {
    this.messages.push({
      from: 'user',
      text: this.escapeHtml('Sign up with email'),
    });
    this.scrollSoon();

    this.step = 'askEmail';
    await this.botType(
      `Perfect 🌙<br/>I’ll use your email to keep your <strong>SohumAstroAI</strong> account safe and in sync.<br/><br/><strong>What’s the best email address to reach you at?</strong>`,
      550
    );
  }

  async chooseGoogle() {
    this.messages.push({
      from: 'user',
      text: this.escapeHtml('Continue with Google'),
    });
    this.scrollSoon();
    await this.botType(
      `Soon you’ll be able to glide in with Google ☄️<br/><br/>For now, let’s create a password-based account using your email instead.`,
      650
    );
    this.step = 'askEmail';
  }

  async chooseFacebook() {
    this.messages.push({
      from: 'user',
      text: this.escapeHtml('Continue with Facebook'),
    });
    this.scrollSoon();
    await this.botType(
      `Facebook sign-in is coming in a later constellation ✨<br/><br/>For now, we’ll create a classic email + password account.`,
      650
    );
    this.step = 'askEmail';
  }

  /* ───────────── INPUT HANDLING ───────────── */

  async onSend() {
  const raw = this.currentInput.trim();
  if (!raw || this.loading) return;

  // for password steps, we store masked + plain separately
  if (this.step === 'askPassword' || this.step === 'askConfirm') {
    const safePlain = this.escapeHtml(raw);
    const masked = '*'.repeat(raw.length);

    this.messages.push({
      from: 'user',
      kind: 'password',
      text: this.escapeHtml(masked),   // initial display
      textPlain: safePlain,
      textMasked: this.escapeHtml(masked),
      reveal: false,
    });
  } else {
    // normal user message
    this.messages.push({
      from: 'user',
      text: this.escapeHtml(raw),
      kind: 'normal',
    });
  }

  this.currentInput = '';
  this.scrollSoon();

  // tiny “cosmic” delay so it feels conversational
  this.isTyping = true;
  this.scrollSoon();
  setTimeout(async () => {
    this.isTyping = false;
    await this.routeUserInput(raw);
  }, 350);
}

toggleMsgPassword(index: number) {
  const m = this.messages[index];
  if (!m || m.kind !== 'password') return;
  m.reveal = !m.reveal;
}

  private async routeUserInput(value: string) {
    if (this.step === 'askEmail') {
      await this.handleEmail(value);
    } else if (this.step === 'askPassword') {
      await this.handlePassword(value);
    } else if (this.step === 'askConfirm') {
      await this.handleConfirm(value);
    }
  }

  private async handleEmail(value: string) {
    const email = value.toLowerCase().trim();
    const valid = /\S+@\S+\.\S+/.test(email);

    if (!valid) {
      await this.botType(
        `Hmm… that doesn’t look like a valid email 🪐<br/>Try again with something like <code>you@example.com</code>.`,
        500
      );
      return;
    }

    this.email = email;
    await this.botType(
      `Got it, <strong>${this.escapeHtml(email)}</strong> ✅<br/><br/>Now let’s secure your cosmic doorway.<br/><strong>Create a password</strong> – use at least 8 characters with a mix of letters & numbers.`,
      600
    );
    this.step = 'askPassword';
  }

  private async handlePassword(value: string) {
    const pwd = value;
    const strongEnough =
      pwd.length >= 8 &&
      /[A-Za-z]/.test(pwd) &&
      /\d/.test(pwd);

    if (!strongEnough) {
      await this.botType(
        `That password is a bit too gentle for the cosmos 🌌<br/>Please use <strong>8+ characters</strong> with both letters and numbers.`,
        550
      );
      return;
    }

    this.password = pwd;
    await this.botType(
      `Nice, that’s a strong stellar shield 🛡️<br/><br/><strong>Type your password once more</strong> so I can confirm it.`,
      600
    );
    this.step = 'askConfirm';
  }

 private async handleConfirm(value: string) {
  // If we already asked “Do you want to set a new password?”
  if (this.offeringReset) {
    const answer = value.toLowerCase().trim();

    if (['yes', 'y', 'ok', 'okay', 'sure'].includes(answer)) {
      // user wants a fresh password
      this.password = null;
      this.confirmFailCount = 0;
      this.offeringReset = false;

      await this.botType(
        `No worries at all, it happens to every star traveller sometimes 🌌<br/>
        Let’s just create a <strong>fresh password</strong>.<br/><br/>
        <strong>Type your new password</strong> — at least 8 characters with a mix of letters & numbers.`
      );
      this.step = 'askPassword';
    } else {
      // user wants to try confirming again
      this.offeringReset = false;
      this.confirmFailCount = 0;

      await this.botType(
        `Got it ✨<br/>Let’s try confirming one more time.<br/>
        <strong>Please type the same password you used before.</strong>`
      );
      // stay in askConfirm
    }
    return;
  }

  // Normal confirm behaviour
  if (!this.password) {
    // safety: if somehow we lost the first password, treat this as a new one
    await this.handlePassword(value);
    return;
  }

  if (value !== this.password) {
    this.confirmFailCount++;

    if (this.confirmFailCount >= 3) {
      // after several mismatches, gently suggest starting over
      await this.botType(
        `I’m noticing the passwords don’t quite match a few times in a row 💫<br/>
        It’s totally okay — it’s easy to forget the first one you typed.<br/><br/>
        <strong>Would you like to set a brand-new password instead?</strong><br/>
        Type <code>yes</code> to create a new password, or <code>no</code> to try confirming again.`
      );
      this.offeringReset = true;
    } else {
      await this.botType(
        `Those two passwords don’t match ✨<br/>
        Let’s try again — please re-enter the same password.`
      );
    }
    return;
  }

  // ✅ Passwords match
  this.confirmFailCount = 0;
  this.offeringReset = false;
  await this.createAccount();
}


  /* ───────────── REGISTRATION ───────────── */

  private async createAccount() {
  if (!this.email || !this.password) return;

  this.step = 'registering';
  this.loading = true;
  this.isTyping = true;

  await this.botType(
    `Beautiful 🌠<br/>I’m weaving your <strong>SohumAstroAI</strong> account into the constellation…`,
    800
  );

  try {
    // simple placeholder name – you can later ask for it in the flow
    const name = 'Star Traveler';
    await this.auth.register(name, this.email, this.password);

    // ✅ success
    this.loading = false;
    this.isTyping = false;
    this.step = 'done';

    await this.botType(
      `Your account is ready! 🌈<br/><br/><strong>SohumAstroAI</strong> can now sync your horoscopes, tarot pulls and AI conversations across devices.`,
      650
    );
    await this.botType(
      `Would you like to <strong>log in now</strong> and visit your cosmic dashboard?<br/><br/>Use the <strong>Login now</strong> button below.`,
      550
    );
  } catch (e: any) {
    this.loading = false;
    this.isTyping = false;

    const status = e?.status;
    const rawMsg =
      e?.error?.error ||
      e?.error?.message ||
      e?.message ||
      '';

    // 🔹 Case 1: account already exists
    const looksLikeExists =
      status === 409 || /exist|registered|already/i.test(rawMsg);

    if (looksLikeExists) {
      this.step = 'done';  // show the Login / Maybe later buttons

      await this.botType(
        `It looks like this email is already part of our cosmos ✨<br/>
        You’re already a <strong>registered SohumAstroAI traveller</strong>.`,
        650
      );

      await this.botType(
        `Please tap <strong>Login now</strong> below to sign in with your existing account.`,
        550
      );
      return;
    }

    // 🔹 Case 2: other errors (network, server, etc.)
    this.step = 'askEmail';  // gently send them back to email step

    const friendly =
      rawMsg ||
      'Something unexpected interrupted our journey while creating your account.';

    await this.botType(
      `Ah, a small glitch in the cosmic network ☄️<br/>
       <strong>${this.escapeHtml(friendly)}</strong>`,
      700
    );

    await this.botType(
      `Let’s try again, nice and easy.<br/>
       <strong>Please share your email once more</strong> so we can continue.`,
      600
    );
  }
}


  /* ───────────── CTA BUTTONS ───────────── */

  loginNow() {
    this.router.navigateByUrl('/signin');
  }

  maybeLater() {
    this.router.navigateByUrl('/');
  }

  backHome() {
    this.router.navigateByUrl('/');
  }
  private confirmFailCount = 0;
private offeringReset = false;   // true when we’ve asked “do you want a new password?”

}
