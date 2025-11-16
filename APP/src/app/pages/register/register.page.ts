import {
  Component,
  OnInit,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { AuthService } from '../../services/auth.service';

type ChatFrom = 'bot' | 'user';

interface ChatMessage {
  from: ChatFrom;
  text: string;          // for normal messages
  kind?: 'password' | 'normal';

  // for password messages only:
  textPlain?: string;
  textMasked?: string;
  reveal?: boolean;
}

type Step =
  | 'intro'
  | 'chooseMethod'
  | 'askName'
  | 'askEmail'
  | 'askPassword'
  | 'askConfirm'
  | 'askCaptcha'
  | 'registering'
  | 'done';

@Component({
  standalone: true,
  selector: 'app-register',
  imports: [CommonModule, FormsModule, RouterModule, IonContent],
  templateUrl: './register.page.html',
  styleUrls: ['./register.page.scss'],
})
export class RegisterPage implements OnInit {
  @ViewChild('scrollPane') scrollPane!: ElementRef<HTMLDivElement>;

  messages: ChatMessage[] = [];
  step: Step = 'intro';

  showPassword = false;
  currentInput = '';
  loading = false;
  isTyping = false;

  // captured data
  private name: string | null = null;
  private email: string | null = null;
  private password: string | null = null;

  // password confirm recovery
  private confirmFailCount = 0;
  private offeringReset = false;

  // simple numeric captcha
  private captchaQuestion: string | null = null;
  private captchaAnswer: number | null = null;
  private captchaFailCount = 0;

  constructor(
    private router: Router,
    private auth: AuthService
  ) {}

  async ngOnInit() {
    await this.playIntroScript();
    this.step = 'chooseMethod';
  }

  /* UTIL ----------------------------------------------------------- */

  togglePassword() {
    this.showPassword = !this.showPassword;
  }

  toggleMsgPassword(index: number) {
    const m = this.messages[index];
    if (!m || m.kind !== 'password') return;
    m.reveal = !m.reveal;
  }

  private scrollSoon() {
    setTimeout(() => {
      if (!this.scrollPane) return;
      const el = this.scrollPane.nativeElement;
      el.scrollTop = el.scrollHeight;
    }, 10);
  }

  private escapeHtml(v: string): string {
    return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private titleCaseName(v: string): string {
    return v
      .split(' ')
      .filter(Boolean)
      .map(p => p[0]?.toUpperCase() + p.slice(1).toLowerCase())
      .join(' ');
  }

  /* INTRO SCRIPT --------------------------------------------------- */

  private async playIntroScript() {
    const lines: string[] = [
      `Hi, I’m <strong>SohumAstro AI 🤖✨</strong>.`,
      `I’ll help you create a secure account so your <strong>horoscopes, tarot pulls and AI chats</strong> stay in sync across all your devices.`,
      `We’ll move step by step – nice and easy. <br/><br/><strong>How would you like to sign up?</strong>`,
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
        this.messages.push({ from: 'bot', text, kind: 'normal' });
        this.isTyping = false;
        this.scrollSoon();
        resolve();
      }, delay);
    });
  }

  /* CHOICE HANDLERS ----------------------------------------------- */

  async chooseEmail() {
    this.messages.push({
      from: 'user',
      text: this.escapeHtml('Use my email'),
      kind: 'normal',
    });
    this.scrollSoon();

    this.step = 'askName';
    await this.botType(
      `Wonderful 🌙<br/>First, <strong>what should we call you</strong> in your SohumAstro AI readings?`,
      550
    );
  }

  async chooseGoogle() {
    this.messages.push({
      from: 'user',
      text: this.escapeHtml('Continue with Google'),
      kind: 'normal',
    });
    this.scrollSoon();

    await this.botType(
      `Google sign-in is coming in a future constellation ☄️<br/><br/>For now, we’ll create a classic <strong>email + password</strong> account.`,
      650
    );
    this.step = 'askName';
    await this.botType(
      `First, <strong>what name</strong> should appear on your SohumAstro AI profile?`,
      550
    );
  }

  async chooseFacebook() {
    this.messages.push({
      from: 'user',
      text: this.escapeHtml('Continue with Facebook'),
      kind: 'normal',
    });
    this.scrollSoon();

    await this.botType(
      `Facebook sign-in will arrive in a later update ✨<br/><br/>Let’s start with a secure email account today.`,
      650
    );
    this.step = 'askName';
    await this.botType(
      `Tell me <strong>the name you’d like us to use</strong> in your readings.`,
      550
    );
  }

  /* INPUT FLOW ---------------------------------------------------- */

  async onSend() {
    const raw = this.currentInput.trim();
    if (!raw || this.loading) return;

    // render user message
    if (this.step === 'askPassword' || this.step === 'askConfirm') {
      const safePlain = this.escapeHtml(raw);
      const masked = '*'.repeat(raw.length);
      this.messages.push({
        from: 'user',
        kind: 'password',
        text: this.escapeHtml(masked),
        textPlain: safePlain,
        textMasked: this.escapeHtml(masked),
        reveal: false,
      });
    } else {
      this.messages.push({
        from: 'user',
        text: this.escapeHtml(raw),
        kind: 'normal',
      });
    }

    this.currentInput = '';
    this.scrollSoon();

    this.isTyping = true;
    this.scrollSoon();

    setTimeout(async () => {
      this.isTyping = false;
      await this.routeUserInput(raw);
    }, 350);
  }

  private async routeUserInput(value: string) {
    switch (this.step) {
      case 'askName':
        await this.handleName(value);
        break;
      case 'askEmail':
        await this.handleEmail(value);
        break;
      case 'askPassword':
        await this.handlePassword(value);
        break;
      case 'askConfirm':
        await this.handleConfirm(value);
        break;
      case 'askCaptcha':
        await this.handleCaptcha(value);
        break;
    }
  }

  /* STEP HANDLERS ------------------------------------------------- */

  private async handleName(value: string) {
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      await this.botType(
        `That feels a little short for a star traveller 🌌<br/><strong>Please share at least 2 characters</strong> for your name.`,
        550
      );
      return;
    }

    const pretty = this.titleCaseName(trimmed);
    this.name = pretty;

    await this.botType(
      `Nice to meet you, <strong>${this.escapeHtml(pretty)}</strong> ✨`,
      550
    );
    await this.botType(
      `Next, <strong>what’s the best email address</strong> to keep your SohumAstro AI account in sync?`,
      600
    );

    this.step = 'askEmail';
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
      `Got it, <strong>${this.escapeHtml(email)}</strong> ✅`,
      550
    );

    await this.botType(
      `Now let’s protect your portal.<br/><strong>Create a password</strong> with at least <strong>8 characters</strong> and a mix of letters & numbers.`,
      650
    );

    this.step = 'askPassword';
  }

  private async handlePassword(value: string) {
    const pwd = value;
    const strongEnough =
      pwd.length >= 8 && /[A-Za-z]/.test(pwd) && /\d/.test(pwd);

    if (!strongEnough) {
      await this.botType(
        `That password is a bit too gentle for the cosmos 🌌<br/>Please use <strong>8+ characters</strong> with both <strong>letters & numbers</strong>.`,
        550
      );
      return;
    }

    this.password = pwd;
    await this.botType(
      `Nice, that’s a strong stellar shield 🛡️`,
      550
    );
    await this.botType(
      `For safety, <strong>type the same password once more</strong> so I can confirm it.`,
      600
    );

    this.step = 'askConfirm';
  }

  private async handleConfirm(value: string) {
    // already in “do you want to reset?” mini flow?
    if (this.offeringReset) {
      const answer = value.toLowerCase().trim();
      if (['yes', 'y', 'ok', 'okay', 'sure'].includes(answer)) {
        this.password = null;
        this.confirmFailCount = 0;
        this.offeringReset = false;

        await this.botType(
          `No worries at all, it happens to every star traveller sometimes 🌌<br/>Let’s just create a <strong>fresh password</strong>.<br/><br/><strong>Type your new password</strong> – at least 8 characters with letters & numbers.`
        );
        this.step = 'askPassword';
      } else {
        this.offeringReset = false;
        this.confirmFailCount = 0;

        await this.botType(
          `Got it ✨<br/>Let’s try confirming one more time.<br/><strong>Please type the same password you used before.</strong>`
        );
        // stay in askConfirm
      }
      return;
    }

    if (!this.password) {
      // fallback: treat this as new password
      await this.handlePassword(value);
      return;
    }

    if (value !== this.password) {
      this.confirmFailCount++;

      if (this.confirmFailCount >= 3) {
        await this.botType(
          `I’m noticing the passwords don’t quite match a few times 💫<br/>It’s easy to forget the first one you typed.`,
          650
        );
        await this.botType(
          `Would you like to <strong>set a brand-new password instead?</strong><br/>Type <code>yes</code> to create a new one, or <code>no</code> to try confirming again.`,
          600
        );
        this.offeringReset = true;
      } else {
        await this.botType(
          `Those two passwords don’t match ✨<br/>Let’s try again — please re-enter the same password.`,
          550
        );
      }
      return;
    }

    // Passwords match – go to captcha
    this.confirmFailCount = 0;
    this.offeringReset = false;

    await this.botType(
      `Perfect, your password is confirmed ✅`,
      550
    );
    await this.askCaptcha();
  }

  private async askCaptcha() {
    // generate simple numeric captcha
    const a = Math.floor(5 + Math.random() * 15);  // 5–19
    const b = Math.floor(2 + Math.random() * 8);   // 2–9
    this.captchaAnswer = a + b;
    this.captchaQuestion = `${a} + ${b}`;

    this.step = 'askCaptcha';
    this.captchaFailCount = 0;

    await this.botType(
      `One last thing before we open your portal 🔐`,
      550
    );
    await this.botType(
      `To confirm you’re <strong>not a robot</strong>, please answer this small math question:<br/><br/><strong>${this.captchaQuestion} = ?</strong><br/><span style="opacity:.9">Just type the number, e.g. <code>12</code>.</span>`,
      650
    );
  }

  private async handleCaptcha(value: string) {
    const num = Number(value.trim());
    if (!Number.isFinite(num)) {
      await this.botType(
        `That doesn’t look like a number 🧮<br/>Please answer with digits only, for example <code>12</code>.`,
        550
      );
      return;
    }

    if (this.captchaAnswer !== null && num === this.captchaAnswer) {
      await this.botType(
        `Nice! Human detected ✅<br/>I’ll now create your <strong>SohumAstro AI</strong> account.`,
        600
      );
      await this.createAccount();
      return;
    }

    // wrong answer
    this.captchaFailCount++;
    if (this.captchaFailCount >= 3) {
      await this.botType(
        `This constellation seems tricky 😅`,
        550
      );
      await this.botType(
        `Let’s try a <strong>fresh question</strong>.`,
        500
      );
      await this.askCaptcha();
    } else {
      await this.botType(
        `That wasn’t the answer I was expecting 🌙<br/>Please try again with the correct total for <strong>${this.captchaQuestion}</strong>.`,
        600
      );
    }
  }

  /* ACCOUNT CREATION ---------------------------------------------- */

  private async createAccount() {
    if (!this.email || !this.password) return;

    this.step = 'registering';
    this.loading = true;
    this.isTyping = true;

    await this.botType(
      `Beautiful 🌠<br/>I’m weaving your <strong>SohumAstro AI</strong> account into the constellation…`,
      800
    );

    try {
      const name = this.name || 'Star Traveller';
      await this.auth.register(name, this.email, this.password);

      this.loading = false;
      this.isTyping = false;
      this.step = 'done';

      await this.botType(
        `Your account is ready! 🌈<br/><br/><strong>SohumAstro AI</strong> can now sync your horoscopes, tarot pulls and AI conversations across devices.`,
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

      const looksLikeExists =
        status === 409 || /exist|registered|already/i.test(rawMsg);

      if (looksLikeExists) {
        this.step = 'done';

        await this.botType(
          `It looks like this email is already part of our cosmos ✨<br/>You’re already a <strong>registered SohumAstro AI traveller</strong>.`,
          650
        );
        await this.botType(
          `Please tap <strong>Login now</strong> below to sign in with your existing account.`,
          550
        );
        return;
      }

      // other errors
      this.step = 'askEmail';

      const friendly =
        rawMsg ||
        'Something unexpected interrupted our journey while creating your account.';

      await this.botType(
        `Ah, a small glitch in the cosmic network ☄️<br/><strong>${this.escapeHtml(
          friendly
        )}</strong>`,
        700
      );
      await this.botType(
        `Let’s try again, nice and easy.<br/><strong>Please share your email once more</strong> so we can continue.`,
        600
      );
    }
  }

  /* CTAs ---------------------------------------------------------- */

  loginNow() {
    this.router.navigateByUrl('/login');
  }

  maybeLater() {
    this.router.navigateByUrl('/');
  }

  backHome() {
    this.router.navigateByUrl('/');
  }
}
