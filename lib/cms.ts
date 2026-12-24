import { isArchived } from '@/lib/archive'

// Editable fields for each public page. Defaults match what the pages show
// when nothing has been saved, so "Reset to defaults" restores the original site.

export type FieldType = 'text' | 'textarea' | 'image' | 'url' | 'select'

export type Field = {
  key: string
  label: string
  type: FieldType
  default: string
  hint?: string
  options?: { value: string; label: string }[]
}

export type Section = { title: string; fields: Field[] }
export type PageConfig = { slug: string; name: string; previewPath: string; sections: Section[] }

/** Pages the PPG manager may edit (everything else is Marketing / admins). */
export const PPG_PAGES = ['holdings']

/** Founding (FIG Constitution): started in 2005, fund capital received April 2006. */
const HISTORY_TEXT = 'Fairfield Investment Group was founded in 2005, and its fund received its first capital in April 2006. The group was established to bring together motivated students who share a passion for investing and understanding the dynamics of financial markets. Since its inception, Fairfield Investment Group has challenged students through collaboration and hands-on experience, helping prepare them for future careers in the finance industry.'
const PLACEMENTS_TEXT = "FIG members represent Fairfield's most committed candidates for employment in finance. Our members and alumni have gone on to roles across investment banking, wealth management, capital markets, accounting, consulting and more."

export const PAGES: PageConfig[] = [
  {
    slug: 'home', name: 'Homepage', previewPath: '/',
    sections: [
      {
        title: 'Hero Banner', fields: [
          { key: 'hero_image',        label: 'Hero Image',       type: 'image',    default: '/Website Assets/Home/Dolan.jpeg' },
          { key: 'hero_title',        label: 'Hero Title',       type: 'text',     default: 'Fairfield Investment Group' },
          { key: 'hero_btn_text',     label: 'Button Text',      type: 'text',     default: 'Learn More' },
          { key: 'hero_btn_url',      label: 'Button URL',       type: 'url',      default: '/about' },
        ],
      },
      {
        title: 'History Section', fields: [
          { key: 'history_title', label: 'Title',     type: 'text',     default: 'Established in 2005' },
          { key: 'history_text',  label: 'Paragraph', type: 'textarea', default: HISTORY_TEXT },
        ],
      },
      {
        title: 'Facts & Figures', fields: [
          { key: 'stat_1_value', label: 'Stat 1 — Number',  type: 'text', default: '$230K+' },
          { key: 'stat_1_label', label: 'Stat 1 — Label',   type: 'text', default: 'Assets Under Management' },
          { key: 'stat_2_value', label: 'Stat 2 — Number',  type: 'text', default: '60+' },
          { key: 'stat_2_label', label: 'Stat 2 — Label',   type: 'text', default: 'Active Members' },
          { key: 'stat_3_value', label: 'Stat 3 — Number',  type: 'text', default: '8' },
          { key: 'stat_3_label', label: 'Stat 3 — Label',   type: 'text', default: 'Investment Sectors' },
        ],
      },
      {
        title: 'About FIG Section', fields: [
          { key: 'about_title', label: 'Heading',  type: 'text',     default: 'About FIG' },
          { key: 'about_text',  label: 'Body',     type: 'textarea', default: "Discover the Fairfield Investment Group's mission, history, and vision. Learn how we provide unparalleled hands-on portfolio management experience, educational resources, and professional development opportunities to prepare students for successful careers in finance." },
          { key: 'about_btn',   label: 'Button',   type: 'text',     default: 'Learn More' },
          { key: 'about_image', label: 'Photo',    type: 'image',    default: '/Website Assets/Home/IEX Trip.jpeg' },
        ],
      },
      {
        title: 'Placements Section', fields: [
          { key: 'placements_title', label: 'Heading', type: 'text',     default: 'Our Placements' },
          { key: 'placements_text',  label: 'Body',    type: 'textarea', default: 'See where FIG members and alumni work, class by class, from wealth management and capital markets to accounting, consulting and sales.' },
          { key: 'placements_btn',   label: 'Button',  type: 'text',     default: 'See Placements' },
          { key: 'placements_image', label: 'Image',   type: 'image',    default: '/Website Assets/About/Our Placements.png' },
        ],
      },
      {
        title: 'Our Holdings Section', fields: [
          { key: 'holdings_title', label: 'Heading', type: 'text',     default: 'Our Holdings' },
          { key: 'holdings_text',  label: 'Body',    type: 'textarea', default: 'See exactly how the Fairfield Investment Group manages its real-capital portfolio. This page provides full transparency into our current investments, including real-time performance data, asset allocation, and the rationale behind our investment decisions.' },
          { key: 'holdings_btn',   label: 'Button',  type: 'text',     default: 'View Holdings' },
          { key: 'holdings_image', label: 'Photo',   type: 'image',    default: '/Website Assets/Home/Fairfield University Campus Home Background.png' },
        ],
      },
      {
        title: 'Resources Section', fields: [
          { key: 'resources_title', label: 'Heading', type: 'text',     default: 'Resources' },
          { key: 'resources_text',  label: 'Body',    type: 'textarea', default: 'Access a curated vault of exclusive materials, including protected educational documents, stock research guides, resume templates, and essential recruiting advice. These resources are designed to give our members a competitive edge in their finance careers.' },
          { key: 'resources_btn',   label: 'Button',  type: 'text',     default: 'Explore Resources' },
          { key: 'resources_image', label: 'Photo',   type: 'image',    default: '/Website Assets/Home/Alumni Panel.jpeg' },
        ],
      },
      {
        title: 'Get Involved Section', fields: [
          { key: 'getinvolved_title', label: 'Heading', type: 'text',     default: 'Get Involved' },
          { key: 'getinvolved_text',  label: 'Body',    type: 'textarea', default: 'Ready to take your passion for finance to the next level? Learn more about the recruitment timeline, the application process, and the exclusive professional development and networking opportunities that come with being an active member of the Fairfield Investment Group.' },
          { key: 'getinvolved_btn',   label: 'Button',  type: 'text',     default: 'Join Us' },
          { key: 'getinvolved_image', label: 'Photo',   type: 'image',    default: '/Website Assets/Home/IEX Trip (2).jpeg' },
        ],
      },
    ],
  },
  {
    slug: 'about', name: 'About Us', previewPath: '/about',
    sections: [
      {
        title: 'Hero Banner', fields: [
          { key: 'hero_image',    label: 'Hero Image',    type: 'image', default: '/Website Assets/About/Serious Group Photo.png' },
          { key: 'hero_title',    label: 'Hero Title',    type: 'text',  default: 'Established in 2005' },
          { key: 'hero_subtitle', label: 'Hero Subtitle', type: 'text',  default: 'Educating Fairfield students through real investing experience and financial leadership.' },
        ],
      },
      {
        title: 'About Us', fields: [
          { key: 'about_title', label: 'Heading',     type: 'text',     default: 'About Us' },
          { key: 'about_p1',    label: 'Paragraph 1', type: 'textarea', default: "The Fairfield Investment Group (FIG) is Fairfield University's premier student-run fund. The group was first established with a small group of ten students and has since grown exponentially, developing a robust network of alumni and maintaining a significant presence on campus." },
          { key: 'about_p2',    label: 'Paragraph 2', type: 'textarea', default: "FIG's core mandate is to educate all students at Fairfield on the skills needed to become a proficient investor. We achieve this by providing a unique, hands-on opportunity to research and pitch investments, effectively bridging the gap between classroom theory and real-world application." },
          { key: 'about_p3',    label: 'Paragraph 3', type: 'textarea', default: 'Our analysts and members regularly spend time discussing the linkages in the economy, the impact of major market players, central bank policy, and other current events that actively affect financial markets.' },
          { key: 'about_image', label: 'Photo',        type: 'image',    default: '/Website Assets/Group Photos/Smiling Group Photo %231.JPG' },
          { key: 'history_btn', label: 'Button',       type: 'text',     default: 'Our History, Mission & Values', hint: 'Opens the History, Mission & Values page.' },
        ],
      },
      // The first card is about the Performance Group, so it's put away with it. Its text stays saved.
      ...(isArchived('ppg') ? [] : [{
        title: 'About the Group — Card 1', fields: [
          { key: 'card1_image', label: 'Image', type: 'image',    default: '/Website Assets/About/IEX Trip (2).jpeg' },
          { key: 'card1_title', label: 'Title', type: 'text',     default: 'Portfolio Performance Group' },
          { key: 'card1_text',  label: 'Body',  type: 'textarea', default: "The Portfolio Performance Group focuses on analyzing and tracking FIG's portfolio performance across sectors, comparing returns to key benchmarks. Members gain experience in data analysis, financial modeling, and portfolio management while identifying opportunities and improving investment strategy." },
        ],
      } satisfies Section]),
      {
        title: `About the Group — Card ${isArchived('ppg') ? 1 : 2}`, fields: [
          { key: 'card2_image', label: 'Image', type: 'image',    default: '/Website Assets/About/Alumni Panel.jpeg' },
          { key: 'card2_title', label: 'Title', type: 'text',     default: 'Meeting Details' },
          { key: 'card2_text',  label: 'Body',  type: 'textarea', default: "FIG holds weekly general meetings where members discuss and vote on stock proposals and share insights on the economy, the Fed, and market trends. Students can also write for The Stag Market, FIG's weekly newsletter featuring key economic and market updates." },
        ],
      },
      {
        title: `About the Group — Card ${isArchived('ppg') ? 2 : 3}`, fields: [
          { key: 'card3_image', label: 'Image', type: 'image',    default: '/Website Assets/About/IEX Trip.jpeg' },
          { key: 'card3_title', label: 'Title', type: 'text',     default: 'Special Events' },
          { key: 'card3_text',  label: 'Body',  type: 'textarea', default: 'FIG members and alumni bring experience from all areas of the financial services industry, offering opportunities for members to network and build connections. The club regularly hosts alumni panels and exclusive recruiting events to help members prepare for future careers.' },
        ],
      },
      {
        title: 'Placements Teaser', fields: [
          { key: 'placements_title', label: 'Heading',     type: 'text',     default: 'Our Placements' },
          { key: 'placements_text',  label: 'Description', type: 'textarea', default: PLACEMENTS_TEXT, hint: 'The full list is on the Placements page.' },
          { key: 'placements_btn',   label: 'Button',      type: 'text',     default: 'See Our Placements' },
        ],
      },
    ],
  },
  {
    slug: 'members', name: 'Members', previewPath: '/members',
    sections: [
      {
        title: 'Hero Banner', fields: [
          { key: 'hero_image',    label: 'Hero Image',    type: 'image', default: '/Website Assets/Group Photos/Smiling Group Photo %231.JPG' },
          { key: 'hero_title',    label: 'Hero Title',    type: 'text',  default: 'Members' },
          { key: 'hero_subtitle', label: 'Hero Subtitle', type: 'text',  default: 'Meet the students who run the Fairfield Investment Group.' },
        ],
      },
    ],
  },
  {
    // The wording comes from the FIG Constitution.
    slug: 'history', name: 'History, Mission & Values', previewPath: '/about/history',
    sections: [
      {
        title: 'Hero Banner', fields: [
          { key: 'hero_image',    label: 'Hero Image',    type: 'image', default: '/Website Assets/Home/Dolan.jpeg' },
          { key: 'hero_title',    label: 'Hero Title',    type: 'text',  default: 'History, Mission & Values' },
          { key: 'hero_subtitle', label: 'Hero Subtitle', type: 'text',  default: 'Started by a student in 2005 and run by students ever since.' },
        ],
      },
      {
        title: 'History', fields: [
          { key: 'history_title', label: 'Heading', type: 'text', default: 'Our History' },
          {
            key: 'history_text', label: 'Text', type: 'textarea', hint: 'Press Enter to start a new paragraph.',
            default: `The Fairfield Investment Group began with a student's idea. In 2005, Ada Sim saw that other universities had investment groups led by students and set out to build one at Fairfield. She and fellow students traveled to the RISE competition in Dayton, Ohio, with Dr. Michael Tucker to see how other student funds were run.
Ada and Dr. Walter Hlawitschka, then a Fairfield finance professor, asked the University's Board of Trustees to create a fund run entirely by students. When that wasn't possible with the University's endowment, they formed FIG with a small group of students, independent of the University and with its own money. In February 2006, four of our students competed at the University of Toronto. On April 5, 2006, the fund received its first capital.
FIG is still independent today, and students research, debate and decide every investment. We are grateful to the faculty and the Dolan School of Business, whose support helped us start. Our early members went on to roles and internships at firms including Merrill Lynch, UBS, Goldman Sachs and JPMorgan.`,
          },
          { key: 'history_image', label: 'Photo', type: 'image', default: '/Website Assets/About/IEX Trip (2).jpeg' },
        ],
      },
      {
        title: 'Mission', fields: [
          { key: 'mission_title',     label: 'Heading',   type: 'text',     default: 'Our Mission' },
          { key: 'mission_statement', label: 'Mission',   type: 'textarea', default: 'The Fairfield Investment Group prepares students for successful careers by connecting them with professionals and exposing them to a wide range of career fields through networking and hands-on learning.' },
          { key: 'mission_text',      label: 'Paragraph', type: 'textarea', default: 'Our goal is to teach members how to ask thoughtful, effective questions, a skill that opens doors in interviews, internships and beyond. Our community brings together like-minded, driven students who share the same ambition and push each other to grow. Together, we build knowledge, confidence and relationships that turn goals into opportunities.' },
        ],
      },
      {
        title: 'Values', fields: [
          { key: 'values_title', label: 'Heading',         type: 'text',     default: 'Our Values' },
          { key: 'value1_title', label: 'Value 1',         type: 'text',     default: 'Ask more' },
          { key: 'value1_text',  label: 'Value 1 — Text',  type: 'textarea', default: 'Curiosity is the foundation of FIG, so members should never fake understanding. We create an environment where everyone feels comfortable asking questions in meetings, interviews and networking events, because people who ask good questions learn faster and stand out.' },
          { key: 'value2_title', label: 'Value 2',         type: 'text',     default: 'Connect more' },
          { key: 'value2_text',  label: 'Value 2 — Text',  type: 'textarea', default: 'Every conversation is a chance to learn about a field, meet a professional or build a relationship. We expect all members to show up prepared, follow up and treat networking as an opportunity to connect in a new capacity.' },
          { key: 'value3_title', label: 'Value 3',         type: 'text',     default: 'Rise together' },
          { key: 'value3_text',  label: 'Value 3 — Text',  type: 'textarea', default: "Ambition is contagious in the right room. Members share opportunities, help each other prepare and celebrate each other's wins, because the group gets stronger when everyone in it does. We want all our fellow members to succeed, and we expect respect to go both ways." },
        ],
      },
    ],
  },
  {
    slug: 'placements', name: 'Placements', previewPath: '/placements',
    sections: [
      {
        title: 'Hero Banner', fields: [
          { key: 'hero_image',    label: 'Hero Image',    type: 'image', default: '/Website Assets/Group Photos/Smiling Group Photo %232.JPG' },
          { key: 'hero_title',    label: 'Hero Title',    type: 'text',  default: 'Placements' },
          { key: 'hero_subtitle', label: 'Hero Subtitle', type: 'text',  default: 'Where FIG members and alumni are building their careers.' },
        ],
      },
      {
        title: 'Introduction', fields: [
          { key: 'intro_title', label: 'Heading',   type: 'text',     default: 'Our Placements' },
          { key: 'intro_text',  label: 'Paragraph', type: 'textarea', default: PLACEMENTS_TEXT },
        ],
      },
      {
        title: 'Call to Action', fields: [
          { key: 'cta_title', label: 'Heading', type: 'text', default: 'Start your career with FIG' },
          { key: 'cta_btn',   label: 'Button',  type: 'text', default: 'Get Involved', hint: 'Links to the Get Involved page.' },
        ],
      },
    ],
  },
  {
    slug: 'holdings', name: 'Holdings', previewPath: '/holdings',
    sections: [
      {
        title: 'Hero Banner', fields: [
          { key: 'hero_image', label: 'Hero Image', type: 'image', default: '/Website Assets/Holdings/Our Holdings Header Background.png' },
          { key: 'hero_title', label: 'Hero Title', type: 'text',  default: 'Portfolio Holdings' },
        ],
      },
      {
        title: 'Holdings Display', fields: [
          {
            key: 'display', label: 'What to show', type: 'select', default: 'sheet',
            options: [
              { value: 'sheet', label: 'Embedded Google Sheet' },
              { value: 'table', label: 'Live table from the member portal (tickers & prices only)' },
            ],
            hint: 'The live table uses the holdings PMs keep up to date in the portal. Share counts are never shown publicly.',
          },
          { key: 'sheet_title', label: 'Section Title', type: 'text', default: 'Live Portfolio Tracker' },
          {
            key: 'sheet_url', label: 'Google Sheet Embed URL', type: 'url',
            hint: 'In Google Sheets: File → Share → Publish to web → choose "Web page" → copy the URL',
            default: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQDYPOaxpRAbVrWFUUrspX2DnOKFDemKW7J55Y93kM_n-wG2xzutbMdWIbZv6aip6CmzNmVh4YaVlKL/pubhtml?gid=706692621&single=true&widget=true&headers=false',
          },
        ],
      },
      {
        title: 'Reports', fields: [
          { key: 'reports_title', label: 'Section Heading', type: 'text', default: 'Portfolio Reports', hint: 'Shown under the holdings when at least one report is published (Website Content → Reports).' },
        ],
      },
    ],
  },
  {
    slug: 'get-involved', name: 'Get Involved', previewPath: '/get-involved',
    sections: [
      {
        title: 'Hero Banner', fields: [
          { key: 'hero_image',    label: 'Hero Image',    type: 'image', default: '/Website Assets/Get Involved/Get Involved Background Header.png' },
          { key: 'hero_title',    label: 'Hero Title',    type: 'text',  default: 'Get Involved' },
          { key: 'hero_subtitle', label: 'Hero Subtitle', type: 'text',  default: 'Join Fairfield Investment Group and start building your career in finance today.' },
        ],
      },
      {
        title: 'Recruitment Timeline', fields: [
          { key: 'recruit_title', label: 'Heading',     type: 'text',     default: "Recruitment Timeline (Spring Semester 26')" },
          { key: 'recruit_text',  label: 'Description', type: 'textarea', default: 'Applications open DATE TBD. Resume screenings and interviews will take place in early December. Final decisions are sent out over winter break, before our first spring meeting.' },
          { key: 'recruit_image', label: 'Photo',       type: 'image',    default: '/Website Assets/Get Involved/Alumni Panel.jpeg' },
        ],
      },
      {
        title: 'Application Process', fields: [
          { key: 'app_title', label: 'Heading',     type: 'text',     default: 'Application Process' },
          { key: 'app_text',  label: 'Intro Text',  type: 'textarea', default: 'The Fairfield Investment Group application process is designed to identify driven, collaborative students who share a passion for investing and learning. The process includes:' },
          {
            key: 'app_steps', label: 'Steps (one per line)', type: 'textarea',
            hint: 'Each line becomes a bullet point',
            default: `Submit your application
Resume screening
In-person interview with a Portfolio Manager`,
          },
          { key: 'app_image', label: 'Photo', type: 'image', default: '/Website Assets/Event Photos/Guy Adami/DSC_0197.JPG' },
        ],
      },
      {
        title: 'What We Offer', fields: [
          { key: 'offer_title', label: 'Heading', type: 'text', default: 'What We Offer' },
          {
            key: 'offer_items', label: 'Offer Items (one per line)', type: 'textarea',
            hint: 'Each line becomes a bullet. Use "Bold Label: description" format.',
            default: `Hands-On Experience: Manage a live portfolio worth over $250K+ contributing to real investment decisions that drive our fund's performance.
Professional Development: Learn critical skills in financial modeling, analysis, and presentation under the guidance of experienced portfolio managers.
Exclusive Career & Networking Opportunities: Access alumni mentorship, internship pipelines, and recruiting events with leading financial firms.`,
          },
          { key: 'offer_image', label: 'Photo', type: 'image', default: '/Website Assets/Get Involved/IEX Trip.jpeg' },
        ],
      },
      {
        title: 'Call to Action', fields: [
          { key: 'cta_title',    label: 'CTA Heading',       type: 'text', default: 'Ready to Join?', hint: 'The Apply now button under it opens the application form set in Recruiting → Settings.' },
        ],
      },
    ],
  },
  {
    slug: 'resources', name: 'Resources', previewPath: '/resources',
    sections: [
      {
        title: 'The Vault', fields: [
          { key: 'vault_title', label: 'Title',       type: 'text',     default: '🔒 The Vault' },
          { key: 'vault_text',  label: 'Description', type: 'textarea', default: 'Access exclusive FIG pitch decks, research materials, and internal resources.' },
          { key: 'vault_url',   label: 'Button URL',  type: 'url',      default: 'https://forms.gle/3rXfFHs9rLe9UtHt6' },
          { key: 'vault_btn',   label: 'Button Text', type: 'text',     default: 'Access The Vault' },
        ],
      },
      {
        title: 'Stocks Links',
        fields: [
          { key: 'stocks_title', label: 'Section Heading', type: 'text', default: 'Stocks' },
          {
            key: 'stocks_links', label: 'Links (Label | URL — one per line)', type: 'textarea',
            hint: 'Format each line as:  Link Label | https://the-url.com',
            default: `Investment Research Guide | https://www.wallstreetprep.com/topics/investment-analysis/
Equity Valuation Template | https://corporatefinanceinstitute.com/resources/financial-modeling/equity-template/
Market Screener Tools | https://finviz.com/
Technical Analysis Basics | https://corporatefinanceinstitute.com/resources/career-map/sell-side/capital-markets/technical-analysis/
Financial Ratios Reference | https://corporatefinanceinstitute.com/assets/CFI-Financial-Ratios-Cheat-Sheet-eBook.pdf`,
          },
        ],
      },
      {
        title: 'Resume & Recruiting Links',
        fields: [
          { key: 'resume_title', label: 'Section Heading', type: 'text', default: 'Resume & Recruiting' },
          {
            key: 'resume_links', label: 'Links (Label | URL — one per line)', type: 'textarea',
            hint: 'Format each line as:  Link Label | https://the-url.com',
            default: `Resume Template | https://corporatefinanceinstitute.com/resources/career/free-resume-templates/
Networking Email Guide | https://www.indeed.com/career-advice/career-development/networking-by-email
Banking Interview Prep Guide | https://www.wallstreetprep.com/knowledge/investment-banking-internship-guide/
Interview Preparation Course | https://www.coursera.org/specializations/job-interviewing
Recruiting Timeline & Strategy | https://www.themuse.com/advice/the-ultimate-guide-to-recruiting-season-in-finance`,
          },
        ],
      },
      {
        title: 'Career Advice Links',
        fields: [
          { key: 'career_title', label: 'Section Heading', type: 'text', default: 'Career Advice' },
          {
            key: 'career_links', label: 'Links (Label | URL — one per line)', type: 'textarea',
            hint: 'Format each line as:  Link Label | https://the-url.com',
            default: `Finance Career Roadmap | https://corporatefinanceinstitute.com/resources/career-map/
Guide to Professionalism in the Workplace | https://www.indeed.com/career-advice/career-development/the-ultimate-guide-to-professionalism
Exploring Finance Career Paths | https://www.efinancialcareers.com/news/finance-career-paths
Breaking Into Investment Banking | https://www.wallstreetoasis.com/resources/skills/investment-banking/how-to-break-into-investment-banking
Finding Mentorship in Finance | https://hbr.org/2022/05/how-to-find-a-mentor`,
          },
        ],
      },
    ],
  },
]
