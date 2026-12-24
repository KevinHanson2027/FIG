// The public website's member card, leadership card and bio page. Shared by the
// Members pages and the live preview in the portal's profile editor, so the
// preview always matches the real site.
import Link from 'next/link'
import { paragraphsOf } from '@/lib/format'
import { FIG_PLACEHOLDER, type MemberCardInfo, type PublicMember } from '@/lib/members'
import { BackToMembers } from './BackToMembers'
import { Headshot } from './Headshot'
import { LinkedInLink } from './LinkedInLink'

const MEMBER_HERO = '/Website Assets/Group Photos/Smiling Group Photo %231.JPG'

/** The whole card opens the bio (see .person-bio in globals.css). */
function Links({ m, href }: { m: MemberCardInfo; href: string }) {
  return (
    <div className="person-links">
      <Link href={href} prefetch={false} className="person-bio" aria-label={`Bio of ${m.name}`}>Bio</Link>
      {m.email && <a href={`mailto:${m.email}`} aria-label={`Email ${m.name}`}>Email</a>}
    </div>
  )
}

/** A member's card, in the same format as the Placements page. */
export function MemberCard({ m, href }: { m: MemberCardInfo; href: string }) {
  return (
    <li className="person-card opens-bio">
      <div className="person-photo">
        <Headshot key={m.headshot_url} src={m.headshot_url} name={m.name} sizes="(max-width: 600px) 112px, 280px" />
      </div>
      <div className="person-who">
        <div>
          <h3 className="person-name">{m.name}</h3>
          <p className="person-title">{m.title}</p>
        </div>
        <LinkedInLink url={m.linkedin_url} name={m.name} />
      </div>
      <Links m={m} href={href} />
    </li>
  )
}

/** The Executive Leadership Team's card: wider, with a red top and a framed photo. */
export function LeaderCard({ m, href }: { m: MemberCardInfo; href: string }) {
  return (
    <li className="leader-card opens-bio">
      <div className="person-photo">
        <Headshot key={m.headshot_url} src={m.headshot_url} name={m.name} sizes="(max-width: 600px) 128px, 256px" />
      </div>
      <div className="leader-body">
        <h3 className="leader-name">{m.name}</h3>
        <p className="leader-title">{m.title}</p>
        <div className="leader-links">
          <Links m={m} href={href} />
          <LinkedInLink url={m.linkedin_url} name={m.name} />
        </div>
      </div>
    </li>
  )
}

/** The full bio page: hero banner, headshot, bio and links. */
export function MemberBio({ m, heroHeight }: { m: PublicMember; heroHeight?: number }) {
  const paragraphs = paragraphsOf(m.bio)
  return (
    <>
      <section className="bio-hero" style={heroHeight ? { height: heroHeight } : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={MEMBER_HERO} alt="Fairfield Investment Group members" />
        <div className="bio-hero-overlay" />
        <div className="bio-hero-text"><h1>{m.name}</h1></div>
      </section>

      <div className="bio-container">
        <div className="bio-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.headshot_url || FIG_PLACEHOLDER} alt={m.name} className={m.headshot_url ? undefined : 'is-placeholder'} />
        </div>
        <div className="bio-content">
          <h2>{m.name}</h2>
          <h3>{m.title}</h3>
          {paragraphs.length > 0
            ? paragraphs.map((p, i) => <p key={i} className="bio-text">{p}</p>)
            : <p className="bio-text" style={{ color: '#999' }}>Bio coming soon.</p>}
          <div className="bio-links">
            {m.email && <a href={`mailto:${m.email}`} className="bio-btn">Email</a>}
            {m.linkedin_url && <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" className="bio-btn">LinkedIn</a>}
          </div>
          <div style={{ marginTop: '2.5rem' }}><BackToMembers /></div>
        </div>
      </div>
    </>
  )
}
