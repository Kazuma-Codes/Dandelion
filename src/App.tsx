import React from 'react';
import { Experience } from './components/Experience';
import { SpeedInsights } from '@vercel/speed-insights/next';

export const App: React.FC = () => {
  return (
    <>
    <Experience/>
    <SpeedInsights/>
    </>
  )
};

export default App;
