/**
 * Side-effect imports so each API result module registers its parser with the base
 * `fromResponseBody` routers. Import this entry first from the package barrel so
 * registration is guaranteed even when a bundler tree-shakes unused re-exports.
 */
import '../webscraper/results/ropewikiPageViewResult';
import '../webscraper/results/ropewikiPageLinkPreviewResult';
import '../webscraper/results/ropewikiRegionViewResult';
import '../webscraper/results/routeResult';
import '../webscraper/results/routePreviewResult';
import '../webscraper/results/pagePreviewsResult';
import '../webscraper/results/searchResults';
import '../webscraper/results/ropewikiRegionPreviewsResult';
import '../webscraper/results/ropewikiRegionImagesResult';
import '../webscraper/results/mapDataTileKeysResults';
import '../auth/results/registerAuthResultParsers';
