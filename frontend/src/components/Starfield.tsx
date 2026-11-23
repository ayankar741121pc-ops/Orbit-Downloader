import React, { useMemo } from 'react';

interface StarfieldProps {
  twinkle?: boolean;
}

interface Star {
  id: number;
  x: number; // percentage
  y: number; // percentage
  size: number; // pixels
  opacity: number;
  twinkle: boolean;
  delay: number;
}

export const Starfield: React.FC<StarfieldProps> = ({ twinkle = true }) => {
  // Generate 85 scattered stars with realistic deep-space sparsity
  const stars = useMemo<Star[]>(() => {
    // Seeded/deterministic pseudo-random generator
    let seed = 1337;
    const random = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    const count = 90;
    const list: Star[] = [];

    for (let i = 0; i < count; i++) {
      const x = Math.round(random() * 1000) / 10;
      const y = Math.round(random() * 1000) / 10;
      
      // Sizes: mostly 1px, some 1.5px, rare 2px
      const sizeRoll = random();
      const size = sizeRoll > 0.85 ? 2 : sizeRoll > 0.5 ? 1.4 : 0.9;
      
      // Opacity: subtle brightness variations between 0.18 and 0.75
      const opacity = Math.round((0.18 + random() * 0.57) * 100) / 100;
      
      // Twinkle: only ~15% of stars have subtle twinkle
      const shouldTwinkle = random() < 0.18;
      const delay = Math.round(random() * 80) / 10;

      list.push({
        id: i,
        x,
        y,
        size,
        opacity,
        twinkle: shouldTwinkle,
        delay,
      });
    }

    return list;
  }, []);

  return (
    <div className="starfield-container" aria-hidden="true">
      {stars.map((star) => (
        <div
          key={star.id}
          className={`star ${twinkle && star.twinkle ? 'star-twinkle' : ''}`}
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: `${star.size}px`,
            height: `${star.size}px`,
            opacity: star.opacity,
            animationDelay: `${star.delay}s`,
          }}
        />
      ))}
    </div>
  );
};
