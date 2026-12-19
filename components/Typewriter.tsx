
import React, { useState, useEffect, useRef } from 'react';
import { playText } from '../utils/sound';
import { beginTyping, onSkipTyping } from '../utils/typing';
import { prefersReducedMotion } from '../utils/motion';

interface TypewriterProps {
  text: string;
  speed?: number;
  onComplete?: () => void;
  className?: string;
  enableSound?: boolean;
}

export const Typewriter: React.FC<TypewriterProps> = ({
  text,
  speed = 30,
  onComplete,
  className = "",
  enableSound = true
}) => {
  const [displayedText, setDisplayedText] = useState('');
  const indexRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  // Reset when text changes
  useEffect(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    indexRef.current = 0;

    if (prefersReducedMotion()) {
      setDisplayedText(text);
      if (onComplete) onComplete();
      return;
    }

    setDisplayedText('');

    let finished = false;
    const endTyping = beginTyping();

    const finish = () => {
      if (finished) return;
      finished = true;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setDisplayedText(text);
      endTyping();
      if (onComplete) onComplete();
    };

    const unsubscribe = onSkipTyping(finish);

    timerRef.current = window.setInterval(() => {
      if (indexRef.current < text.length) {
        const char = text.charAt(indexRef.current);
        setDisplayedText((prev) => prev + char);
        indexRef.current += 1;

        // Play sound for non-space characters if enabled
        if (enableSound && char.trim() !== '') {
          playText();
        }
      } else {
        finish();
      }
    }, speed);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      unsubscribe();
      if (!finished) endTyping();
    };
  }, [text, speed, onComplete, enableSound]);

  return (
    <span className={`font-pixel leading-relaxed whitespace-pre-wrap ${className}`}>
      {displayedText}
    </span>
  );
};
