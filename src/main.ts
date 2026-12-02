import '@fontsource/syne/800.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/space-mono/700.css';
import './style.css';

import { renderPlay } from './play.ts';
import { renderReview } from './review.ts';

const root = document.querySelector<HTMLDivElement>('#app')!;
const params = new URLSearchParams(location.search);

if (params.has('all')) renderReview(root);
else renderPlay(root, params);
