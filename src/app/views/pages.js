// 来源与方法, 临床指引 and one guide: the website's pages, words and loading included, without the
// website's footer. pages.css lays their markup out for a phone.
import * as sourcesView from '../../views/sources.js';
import * as guidesView from '../../views/guides.js';
import * as topicView from '../../views/topic.js';

const bare = (view) => ({ ...view, render(el, r, data) { view.render(el, r, data); el.querySelector('.footer')?.remove(); } });

export const sources = bare(sourcesView);
export const guides = bare(guidesView);
export const topic = bare(topicView);
