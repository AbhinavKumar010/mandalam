import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import './GifPicker.css';

const GIPHY_API_KEY = import.meta.env.VITE_GIPHY_API_KEY;

export default function GifPicker({ onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const searchGifs = async (event) => {
    event.preventDefault();
    if (!GIPHY_API_KEY) {
      setError('GIPHY is not configured. Add VITE_GIPHY_API_KEY to UI/.env and restart the frontend.');
      return;
    }
    if (!query.trim()) {
      setError('Enter a search term.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        api_key: GIPHY_API_KEY,
        q: query,
        limit: '24',
        rating: 'g',
        lang: 'en',
      });
      const response = await fetch(`https://api.giphy.com/v1/gifs/search?${params}`);
      if (!response.ok) throw new Error(`GIPHY search failed (${response.status}).`);
      const result = await response.json();
      setGifs((result.data || []).map((gif) => ({
        id: gif.id,
        title: gif.title || 'GIF',
        pageUrl: gif.url,
        previewUrl: gif.images?.fixed_width_small?.url || gif.images?.fixed_width?.url,
        url: gif.images?.downsized_medium?.url || gif.images?.fixed_width?.url || gif.images?.original?.url,
      })).filter((gif) => gif.previewUrl && gif.url));
    } catch (requestError) {
      setError(requestError.message || 'Could not search GIPHY.');
      setGifs([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="gif-picker__backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="gif-picker" role="dialog" aria-modal="true" aria-labelledby="gif-picker-title">
        <header className="gif-picker__header">
          <h2 id="gif-picker-title">Search GIFs</h2>
          <button type="button" onClick={onClose} aria-label="Close GIF picker"><X size={19} /></button>
        </header>
        <form className="gif-picker__search" onSubmit={searchGifs}>
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search GIPHY"
            aria-label="Search GIPHY"
            maxLength={50}
          />
          <button type="submit" disabled={loading}>{loading ? 'Searching…' : 'Search'}</button>
        </form>
        {error && <p className="gif-picker__error" role="alert">{error}</p>}
        {!error && !loading && gifs.length === 0 && (
          <p className="gif-picker__empty">{GIPHY_API_KEY ? 'Search for a GIF to get started.' : 'Add a GIPHY API key to enable search.'}</p>
        )}
        {loading ? (
          <p className="gif-picker__empty" role="status">Searching GIFs…</p>
        ) : (
          <div className="gif-picker__results">
            {gifs.map((gif) => (
              <button key={gif.id} type="button" onClick={() => onSelect(gif)} aria-label={`Select ${gif.title}`}>
                <img src={gif.previewUrl} alt={gif.title} loading="lazy" />
              </button>
            ))}
          </div>
        )}
        <a className="gif-picker__attribution" href="https://giphy.com" target="_blank" rel="noopener noreferrer">
          Powered by GIPHY
        </a>
      </section>
    </div>
  );
}
