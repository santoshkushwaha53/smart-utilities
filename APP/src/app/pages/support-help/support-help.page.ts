// src/app/pages/support-help/support-help.page.ts
import {
  Component,
  ViewChild,
  ElementRef,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonContent,
  IonIcon,
  IonInput,
  IonTextarea,
  IonButton,
} from '@ionic/angular/standalone';
import { HttpClient } from '@angular/common/http';
import { NavController } from '@ionic/angular';
import { environment } from '../../../environments/environment';
import { AuthSessionService } from '../../services/auth-session.service';

interface SupportFaq {
  id: string;
  category: string;
  question: string;
  keywords?: string[];
  answer: string;
}

interface SupportMessage {
  role: 'user' | 'bot';
  text: string;
}

@Component({
  selector: 'app-support-help',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonIcon,
    IonInput,
    IonTextarea,
    IonButton,
  ],
  templateUrl: './support-help.page.html',
  styleUrls: ['./support-help.page.scss'],
})
export class SupportHelpPage implements OnInit {
  @ViewChild('supportBody') supportBodyRef?: ElementRef<HTMLElement>;

  private session = inject(AuthSessionService);

  faqs: SupportFaq[] = [];

  messages: SupportMessage[] = [];
  chatText: string | null = '';

  get hasSearchText(): boolean {
    return (this.chatText || '').length >= 2;
  }

  categories = [
    { id: 'account',   label: 'Login & Account',      icon: 'lock-closed-outline' },
    { id: 'billing',   label: 'Billing & Payments',   icon: 'card-outline' },
    { id: 'technical', label: 'Technical Issues',     icon: 'settings-outline' },
    { id: 'features',  label: 'Features & How-To',    icon: 'bulb-outline' },
    { id: 'feedback',  label: 'Feedback & Ideas',     icon: 'chatbox-ellipses-outline' },
  ];
  selectedCategory: string | null = null;
  filteredFaqs: SupportFaq[] = [];

  // ticket state
  showTicketPrompt = false;
  showForm = false;
  ticketSummary = '';
  ticketDetails = '';
  ticketIssueType = '';          // dropdown selected id
  ticketFileName = '';
  ticketFile: File | null = null;
  ticketError = '';
  ticketSuccess = '';
  ticketSubmitting = false;

  // issue type dropdown options
  issueTypeOptions = [
    { id: 'login',    label: 'Login / Account' },
    { id: 'billing',  label: 'Billing / Payments' },
    { id: 'technical',label: 'Technical issue' },
    { id: 'feature',  label: 'Feature / How-to' },
    { id: 'feedback', label: 'Feedback / Suggestion' },
    { id: 'other',    label: 'Other' },
  ];
  issueTypeOpen = false;

  get ticketIssueTypeLabel(): string {
    const opt = this.issueTypeOptions.find(o => o.id === this.ticketIssueType);
    return opt ? opt.label : '';
  }

  // numeric captcha
  ticketCaptchaQuestion = '';
  private ticketCaptchaAnswer = 0;
  ticketCaptchaInput = '';

  constructor(
    private http: HttpClient,
    private navCtrl: NavController
  ) {}

  ngOnInit(): void {
    this.loadSupportFaqs();
    this.generateCaptcha();

    this.messages.push({
      role: 'bot',
      text:
        'Welcome to SohumAstro Support ✨\n\n' +
        'I’m your cosmic guide for login issues, payments, technical bugs and feature questions. ' +
        'Type your question below or tap a topic chip to explore quick answers.',
    });
    this.scrollConversationToBottom();
  }

  closeSupportPage() {
    this.navCtrl.back();
  }

  private loadSupportFaqs() {
    this.http
      .get<SupportFaq[]>('assets/support/support-faq.json')
      .subscribe({
        next: (data) => {
          this.faqs = data || [];
          this.recomputeFilteredFaqs();
        },
        error: (err) => {
          console.error('Failed to load support FAQ JSON', err);
          this.faqs = [];
        },
      });
  }

  // ==========================================
  // CHAT
  // ==========================================

  send() {
    const text = (this.chatText || '').trim();
    if (!text) return;

    this.showTicketPrompt = false;
    this.messages.push({ role: 'user', text });
    this.scrollConversationToBottom();

    // clear input + list
    this.chatText = '';
    this.filteredFaqs = [];

    const { faq, score } = this.findBestFaq(text);
    let reply: string;

    if (faq && score >= 1) {
      reply = 'Here’s what I found for you 🌙\n\n' + faq.answer;
      this.showTicketPrompt = false;
    } else {
      reply =
        'I read your question, but I couldn’t find an exact match in our help articles.\n\n' +
        'You can try rephrasing, or raise a support ticket so a human from the SohumAstro team can review this for you.';
      this.showTicketPrompt = true;
    }

    this.addBotMessageAnimated(reply);
  }

  private addBotMessageAnimated(fullText: string) {
    const msg: SupportMessage = { role: 'bot', text: '' };
    this.messages.push(msg);
    this.scrollConversationToBottom();

    let index = 0;
    const step = () => {
      index += 2;
      msg.text = fullText.slice(0, index);
      this.scrollConversationToBottom();

      if (index < fullText.length) {
        setTimeout(step, 18);
      }
    };
    step();
  }

  private findBestFaq(userText: string): { faq: SupportFaq | null; score: number } {
    if (!this.faqs?.length) {
      return { faq: null, score: 0 };
    }

    const text = userText.toLowerCase();
    let best: SupportFaq | null = null;
    let bestScore = 0;

    for (const faq of this.faqs) {
      let score = 0;
      const q = faq.question.toLowerCase();

      if (q.includes(text) || text.includes(q)) {
        score += 2;
      }

      for (const kw of faq.keywords || []) {
        const k = kw.toLowerCase();
        if (text.includes(k)) score += 1;
      }

      if (score > bestScore) {
        bestScore = score;
        best = faq;
      }
    }

    return { faq: best, score: bestScore };
  }

  selectFaqQuestion(faq: SupportFaq) {
    this.showTicketPrompt = false;
    this.messages.push({ role: 'user', text: faq.question });
    this.filteredFaqs = []; // hide list

    const reply =
      'Great question! Here’s the best guidance I have for this 💫\n\n' +
      faq.answer;

    this.addBotMessageAnimated(reply);
  }

  // ==========================================
  // INPUT + CHIPS → FAQ LIST
  // ==========================================

  onChatTextChange(ev: any) {
    const value: string = ev?.detail?.value ?? this.chatText ?? '';
    this.chatText = value;
    this.recomputeFilteredFaqs();
  }

  selectCategory(catId: string) {
    if (this.selectedCategory === catId) {
      this.selectedCategory = null;
    } else {
      this.selectedCategory = catId;
    }
    this.recomputeFilteredFaqs();
  }

  private recomputeFilteredFaqs() {
    const q = (this.chatText || '').toLowerCase().trim();

    // typing → global search
    if (q.length >= 2 && this.faqs?.length) {
      const results: { faq: SupportFaq; score: number }[] = [];

      for (const faq of this.faqs) {
        let score = 0;
        const lcQuestion = faq.question.toLowerCase();

        if (lcQuestion.includes(q)) {
          score += 2;
        }

        for (const kw of faq.keywords || []) {
          const k = kw.toLowerCase();
          if (q.includes(k) || k.includes(q)) {
            score += 1;
          }
        }

        if (score > 0) {
          results.push({ faq, score });
        }
      }

      results.sort((a, b) => b.score - a.score);
      this.filteredFaqs = results.slice(0, 8).map((r) => r.faq);
      return;
    }

    // no typing → show by selected chip
    if (this.selectedCategory && this.faqs?.length) {
      this.filteredFaqs = this.faqs.filter(
        (f) => f.category === this.selectedCategory
      );
      return;
    }

    this.filteredFaqs = [];
  }

  // ==========================================
  // TICKET + CAPTCHA
  // ==========================================

  openTicketFromPrompt() {
    this.showTicketPrompt = false;
    this.showForm = true;
    this.generateCaptcha();

    const lastUser = [...this.messages].reverse().find(m => m.role === 'user');
    if (lastUser && !this.ticketSummary) {
      this.ticketSummary = lastUser.text.slice(0, 240);
    }

    this.scrollConversationToBottom();
  }

  dismissTicketPrompt() {
    this.showTicketPrompt = false;
  }

  backToChat() {
    this.showForm = false;
    this.ticketError = '';
    this.ticketSuccess = '';
    this.ticketIssueType = '';
    this.issueTypeOpen = false;
    this.ticketCaptchaInput = '';
  }

  onTicketFileChange(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    this.ticketFile = file;
    this.ticketFileName = file ? file.name : '';
    // image is optional; not uploaded yet
  }

  selectIssueType(opt: { id: string; label: string }) {
    this.ticketIssueType = opt.id;
    this.issueTypeOpen = false;
  }

  private generateCaptcha() {
    const a = 1 + Math.floor(Math.random() * 9);
    const b = 1 + Math.floor(Math.random() * 9);
    this.ticketCaptchaAnswer = a + b;
    this.ticketCaptchaQuestion = `To confirm you are human, what is ${a} + ${b}?`;
    this.ticketCaptchaInput = '';
  }

  refreshCaptcha() {
    this.generateCaptcha();
  }

  submitTicket() {
    this.ticketError = '';
    this.ticketSuccess = '';

    if (!this.ticketIssueType) {
      this.ticketError = 'Please select an issue type.';
      return;
    }
    if (!this.ticketSummary.trim()) {
      this.ticketError = 'Please enter a short question.';
      return;
    }
    if (!this.ticketDetails.trim()) {
      this.ticketError = 'Please describe the issue you are facing.';
      return;
    }
    const userAns = parseInt(this.ticketCaptchaInput || '', 10);
    if (isNaN(userAns) || userAns !== this.ticketCaptchaAnswer) {
      this.ticketError = 'Captcha is incorrect. Please try again.';
      this.generateCaptcha();
      return;
    }

    // Get user from AuthSessionService
    const s: any = (this.session as any).user?.() || null;

    if (!s?.email) {
      this.ticketError = 'Please login before raising a support ticket.';
      return;
    }

    // email and userId are the same
    const email: string = s.email;
    const userId: string = email;

    const payload = {
      email,
      userId,
      issueType: this.ticketIssueType,
      summary: this.ticketSummary.trim(),
      details: this.ticketDetails.trim(),
      // screenshotUrl: undefined  // optional, not used yet
    };

    this.ticketSubmitting = true;

    this.http
      .post<{ ok: boolean; ticketId: number; ticketNo: string; status: string }>(
        `${environment.apiBase}/support-tickets/tickets`,
        payload
      )
      .subscribe({
        next: (resp) => {
          if (!resp?.ok) {
            this.ticketError =
              'Unable to send your support request at the moment. Please try again.';
            this.ticketSubmitting = false;
            return;
          }

          this.ticketSuccess =
            'Your support request has been sent. 💫 Our team will review and get back to you.';
          this.ticketSubmitting = false;

          this.addBotMessageAnimated(
            `I’ve logged your request with our team ✅\n\nTicket No: ${resp.ticketNo}\nWe’ll notify you once there is an update.`
          );

          this.ticketSummary = '';
          this.ticketDetails = '';
          this.ticketIssueType = '';
          this.ticketFileName = '';
          this.ticketFile = null;
          this.ticketCaptchaInput = '';
          this.generateCaptcha();
        },
        error: (err) => {
          console.error('Failed to submit support ticket', err);
          this.ticketError =
            'We could not submit your request due to a network or server issue. Please try again.';
          this.ticketSubmitting = false;
        },
      });
  }

  // scroll so latest answer is always visible (ChatGPT style)
  private scrollConversationToBottom() {
    const el = this.supportBodyRef?.nativeElement;
    if (!el) return;

    setTimeout(() => {
      try {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      } catch {
        el.scrollTop = el.scrollHeight;
      }
    }, 40);
  }
}
