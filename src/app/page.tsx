import {
  Check,
  CheckCheck,
  ClipboardList,
  FileText,
  IndianRupee,
  Users,
  FolderOpen,
  CalendarDays,
  ShieldCheck,
  Smartphone,
  CircleCheck,
  Plus,
  Paperclip,
  CheckCircle2,
  BriefcaseBusiness,
  Building2,
} from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Brand, QudioMark } from "@/components/brand";
import { ProductShowcase } from "@/components/product-showcase";
import { ClientPortalPreview } from "@/components/client-portal-preview";

const workflow = [
  {
    icon: Users,
    title: "Start with the client",
    text: "Add a client, connect their services, and set up the work.",
  },
  {
    icon: FolderOpen,
    title: "Bring everything together",
    text: "Request documents. Review uploads. Ask for what is missing.",
  },
  {
    icon: CheckCheck,
    title: "Move the work forward",
    text: "Prepare, review, complete, and share the deliverable.",
  },
  {
    icon: IndianRupee,
    title: "Close the loop on fees",
    text: "Raise an invoice, record payments, and track the balance.",
  },
];

const questions = [
  [
    "Is Qudio Accounts built for solo CAs, too?",
    "Yes. You can start with your own firm workspace and manage work yourself. Inviting employees and assigning a separate reviewer are optional, so a solo practice does not need team setup to get started.",
  ],
  [
    "What will clients be able to do?",
    "The client portal lets authorized contacts respond to document requests, upload files, view shared progress and deliverables, and access relevant billing information from a mobile browser.",
  ],
  [
    "Does client billing mean bookkeeping?",
    "Client billing covers your firm's professional fees: invoices, payment records, and outstanding balances. Full client accounting and bookkeeping are outside the initial product scope.",
  ],
  [
    "Will Qudio file statutory returns for me?",
    "The initial product organizes work, documents, and deadlines. It does not automatically prepare or submit statutory returns, or replace a CA's professional verification of requirements.",
  ],
  [
    "Can I create an account yet?",
    "Yes. You can create an account, verify your email, and sign in. Firm setup and live client workflows are coming in the next stages. The product previews here use fictional sample data.",
  ],
];

function Ribbons({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`ribbon-scene${compact ? " ribbon-scene-compact" : ""}`}
      aria-hidden="true"
    >
      <div className="ribbon-field">
        <i className="ribbon ribbon-one" />
        <i className="ribbon ribbon-two" />
        <i className="ribbon ribbon-three" />
        <i className="ribbon ribbon-four" />
        <i className="ribbon ribbon-five" />
      </div>
      <div className="ribbon-grain" />
      <div className="ribbon-fog" />
    </div>
  );
}

export default function Home() {
  return (
    <SiteShell>
      <main id="main">
        <section id="top" className="hero">
          <Ribbons />
          <div className="hero-content">
            <div className="hero-brand">
              <QudioMark />
              <span>Qudio Accounts</span>
            </div>
            <h1>
              A clearer way to run
              <br />
              your <span>CA practice.</span>
            </h1>
            <p>
              From the first document to the final invoice.
              <br />
              Bring your clients, work, deadlines, and fees together.
              <br className="hero-break" /> So you always know what needs you
              next.
            </p>
            <div className="hero-actions">
              <a href="#product" className="button button-dark">
                See Qudio in action
              </a>
              <a href="#workflow" className="button button-glass">
                Discover the workflow
              </a>
            </div>
            <div className="hero-for">
              <span /> Built for solo CAs. Ready for growing firms.
            </div>
          </div>
          <div className="hero-bottom">
            <span>LESS CHASING. MORE CLARITY.</span>
            <a
              href="#product"
              className="scroll-cue"
              aria-label="Scroll to the product"
            >
              <span />
            </a>
            <span>YOUR PRACTICE, CONNECTED.</span>
          </div>
        </section>

        <section className="module-rail" aria-label="Connected practice areas">
          <div className="wrap">
            <span className="rail-intro">
              One practice.
              <br />
              <strong>Everything connected.</strong>
            </span>
            <span>
              <Users />
              Clients & contacts
            </span>
            <span>
              <ClipboardList />
              Work & deadlines
            </span>
            <span>
              <FolderOpen />
              Documents
            </span>
            <span>
              <IndianRupee />
              Professional fees
            </span>
          </div>
        </section>

        <section id="product" className="section product-section">
          <div className="wrap">
            <div className="section-heading centered" data-reveal>
              <span className="eyebrow">MEET YOUR NEW WORKSPACE</span>
              <h2>
                The whole picture.
                <br />
                <span className="text-muted">Without the loose ends.</span>
              </h2>
              <p>
                One connected place for the details that keep your practice
                moving.
                <br className="desktop-break" /> Explore your connected
                workspace.
              </p>
            </div>
            <div data-reveal>
              <ProductShowcase />
            </div>
          </div>
        </section>

        <section id="features" className="section features-section">
          <div className="wrap">
            <div className="section-heading split-heading" data-reveal>
              <div>
                <span className="eyebrow">LESS FRICTION, AT EVERY STEP</span>
                <h2>
                  Made for the way
                  <br />
                  your practice works.
                </h2>
              </div>
              <p>
                More than a list of tasks. A shared understanding of what is
                pending, who needs to act, and what comes next.
              </p>
            </div>
            <div className="bento-grid">
              <article className="feature-card feature-clients" data-reveal>
                <div className="feature-copy">
                  <span className="icon-box">
                    <Users size={21} />
                  </span>
                  <h3>
                    One client.
                    <br />
                    Every connection.
                  </h3>
                  <p>
                    Contacts, services, and work belong together. Keep one
                    client record across multiple engagements.
                  </p>
                </div>
                <div
                  className="client-network"
                  role="img"
                  aria-label="Illustration of one client connected to contacts, services, and work"
                >
                  <svg
                    className="network-lines"
                    viewBox="0 0 400 205"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d="M200 115 L60 45 M200 115 L340 42 M200 115 L340 163" />
                    <path
                      className="network-pulse"
                      pathLength="1"
                      d="M200 115 L60 45"
                    />
                    <path
                      className="network-pulse"
                      pathLength="1"
                      d="M200 115 L340 42"
                    />
                    <path
                      className="network-pulse"
                      pathLength="1"
                      d="M200 115 L340 163"
                    />
                  </svg>
                  <div className="network-center">
                    <Building2 size={26} />
                    <strong>Aster Trading</strong>
                    <small>Client record</small>
                  </div>
                  <span className="network-node node-contact">
                    <Users size={16} />
                    Contacts
                  </span>
                  <span className="network-node node-service">
                    <BriefcaseBusiness size={16} />
                    Engagements
                  </span>
                  <span className="network-node node-work">
                    <ClipboardList size={16} />
                    Work items
                  </span>
                </div>
              </article>
              <article className="feature-card feature-deadlines" data-reveal>
                <div className="feature-copy">
                  <span className="icon-box">
                    <CalendarDays size={21} />
                  </span>
                  <h3>
                    Know what
                    <br />
                    needs you next.
                  </h3>
                  <p>
                    See ownership and progress clearly. Keep internal targets
                    separate from statutory due dates.
                  </p>
                </div>
                <div className="deadline-visual">
                  <div className="calendar-heading">
                    <strong>December</strong>
                    <span>Sample internal targets</span>
                  </div>
                  <div className="calendar-week">
                    {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => (
                      <span key={`${day}-${i}`}>{day}</span>
                    ))}
                  </div>
                  <div className="calendar-dates">
                    {[7, 8, 9, 10, 11, 12, 13].map((day) => (
                      <span
                        className={day === 12 ? "date-active" : ""}
                        key={day}
                      >
                        {day}
                      </span>
                    ))}
                  </div>
                  <div className="deadline-event">
                    <span />
                    <div>
                      <strong>Monthly GST preparation</strong>
                      <small>Aster Trading · Internal target</small>
                    </div>
                    <span className="event-date">12 DEC</span>
                  </div>
                </div>
              </article>
              <article className="feature-card feature-documents" data-reveal>
                <div className="feature-copy">
                  <span className="icon-box">
                    <FolderOpen size={21} />
                  </span>
                  <h3>
                    A better home
                    <br />
                    for “please send.”
                  </h3>
                  <p>
                    Give clients a clear request and a simple upload experience.
                    Review each file without losing the conversation.
                  </p>
                </div>
                <div className="document-visual">
                  <div className="document-stack">
                    <div className="document-request">
                      <span className="doc-symbol">
                        <FileText size={22} />
                      </span>
                      <div>
                        <strong>Bank statements</strong>
                        <small>Aster Trading · Document request</small>
                      </div>
                      <span className="status status-green">Received</span>
                    </div>
                    <div className="document-file">
                      <Paperclip size={17} />
                      <span>bank-statement.pdf</span>
                      <CircleCheck size={17} />
                    </div>
                  </div>
                  <div className="document-message">
                    <span className="avatar tone-0">AP</span>
                    <span>Everything you need, in context.</span>
                  </div>
                </div>
              </article>
              <article className="feature-card feature-team" data-reveal>
                <div className="feature-copy">
                  <span className="icon-box">
                    <CheckCheck size={21} />
                  </span>
                  <h3>
                    Clear ownership.
                    <br />
                    Smoother handoffs.
                  </h3>
                  <p>
                    Work on your own or assign it to your team. Keep internal
                    notes and review separate from client-visible progress.
                  </p>
                </div>
                <div className="team-visual">
                  <div className="team-task">
                    <span className="status status-blue">In progress</span>
                    <h4>Annual accounts review</h4>
                    <p>Northstar Studio</p>
                    <div className="team-people">
                      <span className="avatar tone-0">AP</span>
                      <span className="avatar tone-1">NS</span>
                      <span className="avatar tone-2">RK</span>
                      <span>One shared workspace</span>
                    </div>
                  </div>
                  <div className="handoff-note">
                    <CheckCircle2 size={17} />
                    <span>A clear next step for everyone.</span>
                  </div>
                </div>
              </article>
              <article className="feature-card feature-portal" data-reveal>
                <Ribbons />
                <div className="feature-copy">
                  <span className="icon-box">
                    <Smartphone size={21} />
                  </span>
                  <h3>
                    A simpler experience.
                    <br />
                    On your client’s side, too.
                  </h3>
                  <p>
                    Give clients their own space to respond to requests, upload
                    documents, and follow shared work. All from a mobile
                    browser.
                  </p>
                  <div className="portal-feature-points">
                    <span>
                      <CheckCircle2 size={17} /> Clear requests, easy uploads
                    </span>
                    <span>
                      <CheckCircle2 size={17} /> Shared progress, in one place
                    </span>
                    <span>
                      <CheckCircle2 size={17} /> No app installation needed
                    </span>
                  </div>
                </div>
                <ClientPortalPreview />
              </article>
            </div>
            <p className="concept-note">
              Product illustrations show fictional records and sample workflows.
            </p>
          </div>
        </section>

        <section id="workflow" className="workflow-section">
          <div className="wrap">
            <div className="section-heading centered" data-reveal>
              <span className="eyebrow">ONE CONNECTED JOURNEY</span>
              <h2>
                From let’s get started
                <br />
                <span>to all taken care of.</span>
              </h2>
              <p>
                Every stage connected to the same client.
                <br />
                Every handoff with a clear next step.
              </p>
            </div>
            <div className="workflow-track" data-reveal>
              {workflow.map(({ icon: Icon, title, text }, index) => (
                <article key={title}>
                  {index < workflow.length - 1 && (
                    <span className="workflow-connector" aria-hidden="true" />
                  )}
                  <div className="workflow-icon">
                    <Icon size={24} />
                  </div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
            <div className="workflow-footer" data-reveal>
              <span>
                <ShieldCheck size={19} />
                Internal work and client-visible progress stay distinct.
              </span>
              <a href="#billing" className="text-link">
                Explore the billing experience
              </a>
            </div>
          </div>
        </section>

        <section id="billing" className="section billing-section">
          <div className="wrap billing-grid">
            <div className="billing-copy" data-reveal>
              <span className="eyebrow">THE LAST MILE MATTERS</span>
              <h2>
                Good work deserves
                <br />
                <span className="text-muted">a clear fee trail.</span>
              </h2>
              <p>
                Your professional fees belong alongside the services you
                deliver. Keep invoices, payments, and outstanding balances
                connected to the client.
              </p>
              <ul className="check-list">
                <li>
                  <Check />
                  Create and share professional fee invoices
                </li>
                <li>
                  <Check />
                  Record payments against the right invoice
                </li>
                <li>
                  <Check />
                  See what is outstanding and needs follow-up
                </li>
              </ul>
              <div className="billing-footnote">
                <IndianRupee size={20} />
                <p>
                  Your firm’s client billing.
                  <br />
                  <strong>An essential part of the first release.</strong>
                </p>
              </div>
            </div>
            <div className="invoice-stage" data-reveal>
              <div className="invoice-orbit orbit-one" />
              <div className="invoice-orbit orbit-two" />
              <div className="invoice-sheet">
                <div className="invoice-top">
                  <QudioMark />
                  <span>PROFESSIONAL FEES</span>
                </div>
                <div className="invoice-title">
                  <h3>Invoice</h3>
                  <span className="status status-amber">Partially paid</span>
                </div>
                <div className="invoice-parties">
                  <div>
                    <small>BILLED TO</small>
                    <strong>Aster Trading</strong>
                  </div>
                  <div>
                    <small>INVOICE NUMBER</small>
                    <strong>INV-026</strong>
                  </div>
                </div>
                <div className="invoice-line">
                  <span>Accounts preparation</span>
                  <strong>₹9,000</strong>
                </div>
                <div className="invoice-line">
                  <span>Professional review</span>
                  <strong>₹3,500</strong>
                </div>
                <div className="invoice-total">
                  <span>Total professional fees</span>
                  <strong>₹12,500</strong>
                </div>
                <div className="invoice-paid">
                  <span>Payment recorded</span>
                  <strong>₹7,500</strong>
                </div>
                <div className="invoice-balance">
                  <span>Balance remaining</span>
                  <strong>₹5,000</strong>
                </div>
                <div className="invoice-caption">
                  Sample fee record · Not a real invoice
                </div>
              </div>
              <div className="payment-toast">
                <span>
                  <Check size={19} />
                </span>
                <div>
                  <strong>Payment recorded</strong>
                  <small>Connected to the client and invoice.</small>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="firms" className="section firms-section">
          <div className="wrap">
            <div className="section-heading centered" data-reveal>
              <span className="eyebrow">YOUR PRACTICE. YOUR PACE.</span>
              <h2>
                Start with you.
                <br />
                <span className="text-muted">Grow from there.</span>
              </h2>
              <p>
                A solo practice is a complete practice.
                <br />
                Your workspace can grow when your firm does.
              </p>
            </div>
            <div className="firm-cards">
              <article className="solo-card" data-reveal>
                <span className="firm-type">FOR THE SOLO PRACTITIONER</span>
                <div className="solo-visual">
                  <span className="solo-person">You</span>
                  <span className="solo-orbit">
                    <ClipboardList size={20} />
                  </span>
                  <span className="solo-orbit">
                    <Users size={20} />
                  </span>
                  <span className="solo-orbit">
                    <FileText size={20} />
                  </span>
                </div>
                <h3>
                  Your practice.
                  <br />A little more breathing room.
                </h3>
                <p>
                  Start managing clients and work immediately. Work belongs to
                  you by default, with no mandatory team setup or separate
                  reviewer.
                </p>
                <span className="firm-card-note">
                  <Check size={17} />
                  Built for one, from day one.
                </span>
              </article>
              <article className="growing-card" data-reveal>
                <span className="firm-type">FOR THE GROWING FIRM</span>
                <div className="growing-visual">
                  <span className="avatar">AP</span>
                  <span className="avatar">NS</span>
                  <span className="avatar">RK</span>
                  <span className="add-person">
                    <Plus size={20} />
                  </span>
                </div>
                <h3>
                  More people.
                  <br />
                  The same shared picture.
                </h3>
                <p>
                  Invite employees into your existing workspace. Add ownership,
                  permissions, and internal review as your team needs them.
                </p>
                <span className="firm-card-note">
                  <Check size={17} />
                  One workspace, as you grow.
                </span>
              </article>
            </div>
          </div>
        </section>

        <section id="faq" className="section faq-section">
          <div className="wrap faq-grid">
            <div className="section-heading" data-reveal>
              <span className="eyebrow">A LITTLE MORE CLARITY</span>
              <h2>
                Good questions.
                <br />
                <span className="text-muted">Straight answers.</span>
              </h2>
              <p>
                Get to know what Qudio Accounts
                <br className="desktop-break" /> can do for your practice.
              </p>
            </div>
            <div className="faq-list" data-reveal>
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>
                    {question}
                    <Plus size={19} />
                  </summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="closing-section">
          <Ribbons compact />
          <div className="wrap closing-content" data-reveal>
            <QudioMark />
            <span className="eyebrow">YOUR NEXT CHAPTER, CONNECTED</span>
            <h2>
              Less time chasing.
              <br />
              More room for your practice.
            </h2>
            <p>Bring the work, the people, and the details together.</p>
            <a href="#product" className="button button-dark">
              Take a closer look at Qudio
            </a>
            <div className="closing-contact" id="contact">
              <p>Have a question? Let’s talk about your practice.</p>
              <a href="mailto:dev.qudio@gmail.com">
                <span>Contact us</span>
                <span className="closing-contact-email">
                  dev.qudio@gmail.com
                </span>
              </a>
            </div>
          </div>
        </section>
      </main>
      <footer className="footer">
        <div className="wrap">
          <div className="footer-top">
            <div>
              <Brand />
              <p>A clearer way to run your CA practice.</p>
            </div>
            <nav aria-label="Footer navigation">
              <a href="#product">Platform</a>
              <a href="#workflow">How it works</a>
              <a href="#billing">Client billing</a>
              <a href="#faq">FAQs</a>
            </nav>
          </div>
          <div className="footer-bottom">
            <span>© 2026 Qudio Accounts</span>
            <span>Thoughtfully built for Indian CA practices.</span>
            <a href="#top">Back to top</a>
          </div>
        </div>
      </footer>
    </SiteShell>
  );
}
