import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Star } from 'lucide-react';
import { playSave, playMenuMove, playConfirm, playSelect } from '../utils/sound';
import { Typewriter } from './Typewriter';
import { GuestbookEntry } from '../types';
import { API_ENDPOINTS } from '../config/api';
import { unlockAchievement } from '../utils/achievements';
import { SoulHeart } from './SoulHeart';
import { PLAYER_LV } from '../constants';

// API Configuration
const API_URL = API_ENDPOINTS.GUESTBOOK;

// Mock Initial Data for fallback
const daysAgo = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().split('T')[0];
};

// Seed entries so the guestbook feels alive before real visitors arrive.
const SEED_ENTRIES: GuestbookEntry[] = [
  { id: "seed-1", sample: true, name: "mika_404", message: "the secret room is real. i am not joking.", date: daysAgo(1) },
  { id: "seed-2", sample: true, name: "sora.dev", message: "the menu has an order. found it by accident.", date: daysAgo(2) },
  { id: "seed-3", sample: true, name: "KENTA", message: "Tagoly is actually useful. nice work.", date: daysAgo(4) },
  { id: "seed-4", sample: true, name: "nightowl", message: "chiptune at 2am hits different", date: daysAgo(6) },
  { id: "seed-5", sample: true, name: "pixelpanda", message: "ポートフォリオがゲームみたいで楽しい！", date: daysAgo(9) },
];

const mergeEntries = (apiEntries: GuestbookEntry[]): GuestbookEntry[] => {
  const known = new Set(apiEntries.map((entry) => entry.id));
  const seeds = SEED_ENTRIES.filter((entry) => !known.has(entry.id));
  return [...seeds, ...apiEntries].sort((a, b) => b.date.localeCompare(a.date));
};

// Always pinned to the top of the guestbook, regardless of the API response.
const HOST_MESSAGE = "Thank you for visiting! Try different menu orders.";

export const SavePoint: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [entries, setEntries] = useState<GuestbookEntry[]>(SEED_ENTRIES);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [view, setView] = useState<'MENU' | 'GUESTBOOK' | 'THANKS'>('MENU');
  const [openedFromEnding, setOpenedFromEnding] = useState(false);
  const [website, setWebsite] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Connection State
  const [isOffline, setIsOffline] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Fetch Logic: Try API first, fallback to LocalStorage
  const fetchEntries = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error("API Error");
      const data = await res.json();
      setEntries(mergeEntries(data));
      setIsOffline(false);
    } catch {
      console.log("Backend not reachable, switching to Offline Mode (LocalStorage).");
      setIsOffline(true);
      const saved = localStorage.getItem('undertale_guestbook');
      if (saved) {
        setEntries(mergeEntries(JSON.parse(saved)));
      } else {
        setEntries(SEED_ENTRIES);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Initial load
  useEffect(() => {
    fetchEntries();
  }, []);

  // Opened from the ending's SEND FEEDBACK button.
  useEffect(() => {
    const openGuestbook = () => {
      setOpenedFromEnding(true);
      setIsOpen(true);
      setView('GUESTBOOK');
      fetchEntries();
    };
    window.addEventListener('undertale:open-guestbook', openGuestbook);
    return () => window.removeEventListener('undertale:open-guestbook', openGuestbook);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;

    setFormError(null);
    playSave();

    const newEntryPayload = {
      name: name.trim().toUpperCase(),
      message: message.trim(),
      // Honeypot: must stay empty for real users.
      website,
      // Date is set by server, but we set it here for optimistic UI/Offline mode
      date: new Date().toISOString().split('T')[0]
    };

    let success = false;

    // Try API if online
    if (!isOffline) {
      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newEntryPayload)
        });
        if (res.status === 429) {
          setFormError("Too many messages. Please try again in a few minutes.");
          return;
        }
        if (res.status === 400) {
          setFormError("Please check your name (max 12) and message (max 50).");
          return;
        }
        if (res.ok) {
          success = true;
          await fetchEntries(); // Refresh list from server
        } else {
          throw new Error("Save failed");
        }
      } catch {
        setIsOffline(true); // Fallback to offline if request fails
      }
    }

    // Offline / Fallback Logic
    if (isOffline || !success) {
      const localEntry: GuestbookEntry = {
        id: Date.now().toString(),
        ...newEntryPayload
      };
      const newEntries = [localEntry, ...entries].slice(0, 20);
      setEntries(newEntries);
      localStorage.setItem('undertale_guestbook', JSON.stringify(newEntries));
    }

    unlockAchievement('guestbook');
    setName("");
    setMessage("");
    setWebsite("");
    setView(openedFromEnding ? 'THANKS' : 'MENU');
  };

  const handleOpen = () => {
    playSave();
    setOpenedFromEnding(false);
    setIsOpen(true);
    setView('MENU');
    fetchEntries(); // Refresh on open
  };

  const handleClose = () => {
    playConfirm();
    setIsOpen(false);
    setOpenedFromEnding(false);
    setView('MENU');
  };

  return (
    <>
      {/* The Yellow Star */}
      <button
        type="button"
        aria-label="Open Save Point guestbook"
        className="fixed bottom-4 right-8 text-ut-yellow animate-pulse hover:scale-110 transition-transform z-40 group"
        onClick={handleOpen}
        onMouseEnter={() => playMenuMove()}
      >
        <Star className="w-8 h-8 fill-ut-yellow" />
        <span className="absolute -top-8 right-0 font-pixel text-xs bg-black border border-white px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          SAVE
        </span>
      </button>

      {/* The Save Modal */}
      {isOpen && createPortal(
        <div className="fixed inset-0 bg-black/80 z-[130] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={view === 'MENU' ? 'Save Point' : view === 'THANKS' ? 'Feedback sent' : 'Guestbook'}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                handleClose();
                return;
              }
              // Keep global keyboard shortcuts from firing behind the modal.
              event.stopPropagation();
            }}
            className="w-full max-w-lg border-4 border-white bg-black p-6 relative"
          >

            {/* Header */}
            <div className="flex justify-between items-baseline mb-6 border-b-2 border-white pb-2">
              <span className="font-8bit text-ut-yellow text-lg">
                {view === 'MENU'
                  ? 'SAVE POINT'
                  : view === 'GUESTBOOK'
                    ? (openedFromEnding ? 'FEEDBACK' : 'GUESTBOOK')
                    : 'FEEDBACK SENT'}
              </span>
              <span className="font-pixel text-gray-400 text-sm">
                {view === 'MENU' ? `LV ${PLAYER_LV}` : `${entries.filter(entry => !entry.sample).length} RECORDS`}
              </span>
            </div>

            {view === 'MENU' && (
              <div className="space-y-6">
                <div className="font-pixel text-xl leading-relaxed">
                  <Typewriter text="* Seeing the clean code fills you with DETERMINATION." speed={20} />
                </div>

                {/* Status Indicator */}
                <div className="text-xs font-pixel text-gray-500 text-center">
                  * STATUS: <span className={isOffline ? 'text-ut-red' : 'text-green-400'}>{isOffline ? 'LOCAL MODE' : 'SERVER ONLINE'}</span>
                </div>

                <div className="flex justify-between gap-4 mt-8">
                  <button
                    onClick={() => { playConfirm(); setView('GUESTBOOK'); }}
                    className="flex-1 border-2 border-white py-3 hover:bg-ut-yellow hover:text-black hover:border-ut-yellow font-8bit text-sm transition-colors"
                    onMouseEnter={() => playSelect()}
                  >
                    SIGN GUESTBOOK
                  </button>
                  <button
                    onClick={handleClose}
                    className="flex-1 border-2 border-white py-3 hover:bg-white hover:text-black font-8bit text-sm transition-colors"
                    onMouseEnter={() => playSelect()}
                  >
                    RETURN
                  </button>
                </div>
              </div>
            )}

            {view === 'GUESTBOOK' && (
              <div className="flex flex-col h-[400px]">
                {/* Form */}
                <form onSubmit={handleSave} className="mb-6 space-y-3">
                  <div>
                    <input
                      type="text"
                      placeholder="YOUR NAME"
                      maxLength={12}
                      className="w-full bg-black border-b-2 border-gray-600 p-2 font-8bit text-sm text-white placeholder-gray-600 focus:border-ut-yellow focus:outline-none uppercase"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      onClick={() => playSelect()}
                    />
                  </div>
                  <div>
                    <textarea
                      placeholder="MESSAGE (MAX 50 CHARS)"
                      maxLength={50}
                      rows={2}
                      className="w-full bg-black border-b-2 border-gray-600 p-2 font-pixel text-lg text-white placeholder-gray-600 focus:border-ut-yellow focus:outline-none resize-none"
                      value={message}
                      onChange={e => setMessage(e.target.value)}
                      onClick={() => playSelect()}
                    />
                  </div>
                  {/* Honeypot field: hidden from humans, tempting to bots. */}
                  <input
                    type="text"
                    name="website"
                    value={website}
                    onChange={e => setWebsite(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="hidden"
                  />
                  {formError && (
                    <p role="alert" className="font-pixel text-xs text-ut-red">{formError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={!name.trim() || !message.trim() || isLoading}
                    className="w-full bg-ut-yellow text-black font-8bit py-2 text-xs disabled:opacity-50 hover:opacity-90 transition-opacity"
                  >
                    {isLoading ? "SAVING..." : "SAVE RECORD"}
                  </button>
                </form>

                {/* List */}
                <div className="flex-1 overflow-y-auto custom-scrollbar border-t border-white/20 pt-4 space-y-4">
                  {/* Pinned host message */}
                  <div className="font-pixel border-l-2 border-ut-yellow pl-3 pb-3">
                    <div className="flex justify-between items-baseline text-sm">
                      <span className="text-ut-yellow flex items-center gap-2">
                        SHOYA
                        <span className="font-8bit text-[8px] border border-ut-yellow px-1 py-0.5">HOST</span>
                      </span>
                      <span className="text-gray-500 text-xs">PINNED</span>
                    </div>
                    <div className="text-yellow-100 pl-2 border-l-2 border-ut-yellow/40 ml-1 mt-1 break-words">
                      {HOST_MESSAGE}
                    </div>
                  </div>

                  {isLoading && entries.length === 0 && (
                    <div className="text-center font-pixel text-gray-500 animate-pulse">* Loading...</div>
                  )}
                  {entries.map(entry => (
                    <div key={entry.id} className={`font-pixel group ${entry.sample ? 'opacity-70' : ''}`}>
                      <div className={`flex justify-between text-sm transition-colors ${entry.sample ? 'text-gray-400' : 'text-ut-yellow group-hover:text-white'}`}>
                        <span className="flex items-center gap-2">
                          {entry.name}
                          {entry.sample && (
                            <span className="font-8bit text-[7px] border border-gray-600 text-gray-500 px-1 py-0.5">SAMPLE</span>
                          )}
                        </span>
                        <span className="text-gray-500 text-xs">{entry.date}</span>
                      </div>
                      <div className={`pl-2 border-l-2 border-gray-800 ml-1 mt-1 break-words ${entry.sample ? 'text-gray-400' : 'text-white'}`}>
                        {entry.message}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  onClick={() => {
                    if (openedFromEnding) {
                      handleClose();
                    } else {
                      setView('MENU');
                    }
                  }}
                  className="mt-4 text-gray-400 hover:text-white font-pixel text-sm text-center"
                  onMouseEnter={() => playMenuMove()}
                >
                  {openedFromEnding ? '[ BACK TO ENDING ]' : '[ BACK ]'}
                </button>
              </div>
            )}

            {view === 'THANKS' && (
              <div className="flex flex-col items-center justify-center text-center h-[320px]">
                <div className="mb-5">
                  <SoulHeart className="w-12 h-12 text-yellow-400 fill-yellow-400" />
                </div>
                <p className="font-8bit text-ut-yellow text-sm mb-4">FEEDBACK SENT</p>
                <div className="font-pixel text-white text-lg space-y-2 mb-8">
                  <p>* Your message has been saved.</p>
                  <p>* I read every one. Thank you.</p>
                </div>
                <button
                  onClick={handleClose}
                  onMouseEnter={() => playMenuMove()}
                  className="font-8bit text-xs border-2 border-ut-yellow text-ut-yellow px-6 py-3 hover:bg-ut-yellow hover:text-black transition-colors"
                >
                  RETURN TO ENDING
                </button>
              </div>
            )}

          </div>
        </div>,
        document.body
      )}
    </>
  );
};