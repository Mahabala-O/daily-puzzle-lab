import '../lab.ts';
import './style.css';

import { renderPlay } from './play.ts';
import { renderReview } from './review.ts';

const root = document.querySelector<HTMLDivElement>('#app')!;
const params = new URLSearchParams(location.search);

if (params.has('all')) renderReview(root);
else renderPlay(root, params);
