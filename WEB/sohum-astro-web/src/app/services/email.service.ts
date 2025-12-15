import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export type EmailTemplateCode =
  | 'CONTACT_SUPPORT'
  | 'WELCOME'
  | 'VERIFY_EMAIL'
  | 'LOGIN_OTP'
  | 'PASSWORD_RESET'
  | 'PASSWORD_CHANGED'
  | 'BILLING_RECEIPT';

export interface SendEmailRequest {
  templateCode: EmailTemplateCode;

  // recipient (usually user)
  to: string;

  // basic personalization
  name?: string;

  // template variables (dynamic data)
  vars?: Record<string, any>;

  // optional: for support contact
  replyTo?: string;

  // optional: trace/debug
  meta?: Record<string, any>;
}

@Injectable({ providedIn: 'root' })
export class EmailService {
  private readonly apiBase =
    (window as any)?.__env?.apiBase || 'http://localhost:4000';

  constructor(private http: HttpClient) {}

  sendEmail(req: SendEmailRequest) {
    return firstValueFrom(
      this.http.post<{ ok: boolean; id?: string; error?: string }>(
        `${this.apiBase}/api/email/send`,
        req
      )
    );
  }

  // ---------- Convenience wrappers ----------
  contactSupport(payload: { name: string; email: string; subject: string; message: string }) {
    return this.sendEmail({
      templateCode: 'CONTACT_SUPPORT',
      to: 'support@sohumastroai.com',         // backend can also ignore this and use env SUPPORT_TO
      replyTo: payload.email,
      name: payload.name,
      vars: { ...payload }
    });
  }

  welcome(to: string, name: string) {
    return this.sendEmail({ templateCode: 'WELCOME', to, name });
  }

  verifyEmail(to: string, name: string, verifyUrl: string) {
    return this.sendEmail({ templateCode: 'VERIFY_EMAIL', to, name, vars: { verifyUrl }});
  }

  loginOtp(to: string, name: string, otp: string, expiresMinutes = 10) {
    return this.sendEmail({ templateCode: 'LOGIN_OTP', to, name, vars: { otp, expiresMinutes }});
  }

  passwordReset(to: string, name: string, resetUrl: string) {
    return this.sendEmail({ templateCode: 'PASSWORD_RESET', to, name, vars: { resetUrl }});
  }

  passwordChanged(to: string, name: string) {
    return this.sendEmail({ templateCode: 'PASSWORD_CHANGED', to, name });
  }

  billingReceipt(to: string, name: string, vars: {
    invoiceNo: string; amount: string; currency: string; planName: string; purchaseDate: string;
  }) {
    return this.sendEmail({ templateCode: 'BILLING_RECEIPT', to, name, vars });
  }
}
