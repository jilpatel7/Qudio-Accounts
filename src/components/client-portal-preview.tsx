import { Check, CircleCheck, FileText, LockKeyhole, Upload } from "lucide-react";
import { QudioMark } from "./brand";

export function ClientPortalPreview() {
  return (
    <div
      className="portal-preview"
      role="img"
      aria-label="Sample mobile client portal for Aster Trading, showing a document request, an uploaded bank statement, and shared work progress. Fictional data."
    >
      <div className="portal-phone" aria-hidden="true">
        <div className="portal-phone-camera" />
        <div className="portal-browser"><LockKeyhole size={11} /> portal.qudio.example</div>
        <div className="portal-screen">
          <div className="portal-firm"><QudioMark /><strong>Patel &amp; Associates</strong><span>AT</span></div>
          <span className="portal-greeting">YOUR CLIENT SPACE</span>
          <h4>Hello, Aster Trading.</h4>
          <p>Everything you need, in one place.</p>
          <div className="portal-mobile-tabs"><span>Overview</span><span>Documents</span><span>Work</span></div>
          <div className="portal-request-card">
            <span className="portal-request-label">REQUEST FROM YOUR FIRM</span>
            <div className="portal-request-title"><FileText size={18} /><strong>Bank statements</strong></div>
            <p>Share your November statements for your monthly GST preparation.</p>
            <span className="portal-upload"><Upload size={14} /> Upload documents</span>
            <div className="portal-uploaded"><CircleCheck size={14} /><span>bank-statement.pdf</span><Check size={13} /></div>
          </div>
          <div className="portal-work-card">
            <span>SHARED WORK</span>
            <strong>Monthly GST preparation</strong>
            <div className="portal-work-status"><span>In progress</span><span>November</span></div>
            <div className="portal-progress"><span /></div>
            <p><CircleCheck size={12} /> Documents received by your firm</p>
          </div>
        </div>
        <div className="portal-phone-home" />
      </div>
    </div>
  );
}
