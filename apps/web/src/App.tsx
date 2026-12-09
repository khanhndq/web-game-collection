import { useEffect, useState } from 'react';
import { AnimalScreen } from './animal-chess/AnimalScreen';
import { CaroScreen } from './caro/CaroScreen';
import { ChessScreen } from './chess/ChessScreen';
import { EightBallScreen } from './eight-ball/EightBallScreen';
import { Hub } from './Hub';
import { OanquanScreen } from './o-an-quan/OanquanScreen';
import { XiangqiScreen } from './xiangqi/XiangqiScreen';

function currentRoute(): string {
  return window.location.hash.replace(/^#\/?/, '');
}

export function navigate(route: string) {
  window.location.hash = route ? `#/${route}` : '#/';
}

export function App() {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => {
    const onChange = () => setRoute(currentRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  if (route === 'caro') return <CaroScreen onHome={() => navigate('')} />;
  if (route === 'o-an-quan') return <OanquanScreen onHome={() => navigate('')} />;
  if (route === 'xiangqi-chess') return <XiangqiScreen onHome={() => navigate('')} />;
  if (route === 'chess') return <ChessScreen onHome={() => navigate('')} />;
  if (route === 'animal-chess') return <AnimalScreen onHome={() => navigate('')} />;
  if (route === 'eight-ball') return <EightBallScreen onHome={() => navigate('')} />;
  return <Hub onOpen={navigate} />;
}
