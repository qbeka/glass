// asGlass and useGlass on a component the library has never seen, the way a shadcn or Radix
// button forwards its ref. tests/api/wrap.spec.ts drives it.
import { forwardRef, useState, type ButtonHTMLAttributes } from 'react';
import { createRoot } from 'react-dom/client';
import { asGlass, useGlass } from '@qbeka/glass/react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'outline'; size?: 'sm' | 'lg' };
const Button = forwardRef<HTMLButtonElement, Props>(function Button({ variant = 'default', size = 'sm', style, ...rest }, ref) {
  return <button ref={ref} data-variant={variant} data-size={size} style={{ height: size === 'lg' ? 56 : 40, padding: '0 20px', borderRadius: 12, font: '500 15px system-ui', ...style }} {...rest} />;
});

const GlassButton = asGlass(Button, { material: 'frosted' });

function Panel() {
  const ref = useGlass<HTMLDivElement>({ material: 'liquid', radius: 24 });
  return <div ref={ref} id="hooked" style={{ width: 240, height: 120, borderRadius: 24, display: 'grid', placeItems: 'center' }}>Hooked</div>;
}

function App() {
  const [n, setN] = useState(0);
  return (
    <div style={{ width: 960, height: 400, backgroundImage: 'url(/bg/palms.jpg)', backgroundSize: 'cover', display: 'flex', gap: 32, alignItems: 'center', justifyContent: 'center' }}>
      <GlassButton id="wrapped" variant="outline" size="lg" glass={{ tint: '#8fd19e', tintAmount: 0.3 }} onClick={() => setN(n + 1)}>
        Clicked {n}
      </GlassButton>
      <Panel />
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
(window as unknown as { __ready: boolean }).__ready = true;
