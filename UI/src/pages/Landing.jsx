import React from 'react';
import { ArrowRight, Camera, Heart, MessageCircle, Play, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import './Landing.css';

const features = [
  {
    icon: Camera,
    title: 'Share the frame',
    description: 'Post photos and videos, add a caption, and keep the moments you want to share in one place.',
  },
  {
    icon: Sparkles,
    title: 'Stories that feel like today',
    description: 'Share everyday updates with stories that disappear after 24 hours.',
  },
  {
    icon: Play,
    title: 'Make a little motion',
    description: 'Create and watch short vertical videos, with simple tools to trim and style your clips.',
  },
  {
    icon: MessageCircle,
    title: 'Keep in touch',
    description: 'Continue the conversation with direct text, photo, and voice messages.',
  },
  {
    icon: ShieldCheck,
    title: 'Choose your circle',
    description: 'Use private-account and story audience settings to decide who can see your moments.',
  },
  {
    icon: Heart,
    title: 'Find your favorites',
    description: 'React to posts, leave comments, and save the moments you want to revisit.',
  },
];

export default function Landing() {
  return (
    <main className="landing">
      <header className="landing__header">
        <Link className="landing__wordmark" to="/" aria-label="PinaXOM home">PinaXOM</Link>
        <nav className="landing__nav" aria-label="Main navigation">
          <a href="#features">Explore features</a>
          <Link to="/terms">Terms</Link>
        </nav>
        <div className="landing__header-actions">
          <Link className="landing__login" to="/login">Log in</Link>
          <Link className="landing__button landing__button--small" to="/register">Join PinaXOM</Link>
        </div>
      </header>

      <section className="landing__hero">
        <div className="landing__hero-copy">
          <p className="landing__eyebrow"><span /> A little more connected</p>
          <h1>Your moments deserve a place to <em>belong.</em></h1>
          <p className="landing__intro">
            PinaXOM is a place to share photos, short videos, and everyday stories,
            then stay close through conversations with your people.
          </p>
          <div className="landing__hero-actions">
            <Link className="landing__button" to="/register">
              Create your account <ArrowRight size={17} />
            </Link>
            <Link className="landing__text-link" to="/login">Already a member? Log in</Link>
          </div>
          <p className="landing__note">Made for moments big, small, and everything between.</p>
        </div>

        <div className="landing__visual" aria-hidden="true">
          <div className="landing__visual-orbit landing__visual-orbit--one" />
          <div className="landing__visual-orbit landing__visual-orbit--two" />
          <div className="landing__photo">
            <div className="landing__photo-sun" />
            <div className="landing__photo-hill landing__photo-hill--back" />
            <div className="landing__photo-hill landing__photo-hill--front" />
            <span className="landing__photo-label">a day to remember</span>
          </div>
          <div className="landing__story-card">
            <span className="landing__story-ring"><span>✦</span></span>
            <span><strong>Little stories</strong><small>Here for a day, remembered for longer</small></span>
          </div>
          <div className="landing__message-card">
            <span className="landing__message-icon"><MessageCircle size={17} /></span>
            <span><strong>Good to hear from you</strong><small>Keep your people close</small></span>
            <Heart className="landing__message-heart" size={16} fill="currentColor" />
          </div>
          <span className="landing__sparkle landing__sparkle--one">✳</span>
          <span className="landing__sparkle landing__sparkle--two">✦</span>
        </div>
      </section>

      <section className="landing__features" id="features">
        <div className="landing__section-heading">
          <p className="landing__eyebrow">A home for your everyday</p>
          <h2>Share a little. Stay a little closer.</h2>
          <p>Everything you need to share your day and keep up with the people who matter to you.</p>
        </div>
        <div className="landing__feature-grid">
          {features.map(({ icon: Icon, title, description }) => (
            <article className="landing__feature" key={title}>
              <span className="landing__feature-icon"><Icon size={20} strokeWidth={1.8} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing__invite">
        <div>
          <p className="landing__eyebrow">Your story starts here</p>
          <h2>Bring your moments together.</h2>
          <p>Join PinaXOM and make a little space for the things you want to remember.</p>
        </div>
        <Link className="landing__button landing__button--light" to="/register">
          Get started <ArrowRight size={17} />
        </Link>
      </section>

      <footer className="landing__footer">
        <Link className="landing__wordmark" to="/">PinaXOM</Link>
        <p>Share moments. Keep close.</p>
        <div>
          <Link to="/terms">Terms of Service</Link>
          <Link to="/login">Log in</Link>
        </div>
        <small>© PinaXOM · Developed by Michael Abhinav</small>
      </footer>
    </main>
  );
}
