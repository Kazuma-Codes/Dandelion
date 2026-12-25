import React from 'react';
import { Experience } from './components/Experience';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { Analytics } from '@vercel/analytics/react';
export const App: React.FC = () => {
  return (
    <>
    <Experience/>
    <SpeedInsights/>
    <Analytics/>
    </>
  )
};

export default App;
