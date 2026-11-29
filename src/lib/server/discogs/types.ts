export interface DiscogsSearchResult {
	id: number;
	type: string;
	title: string;
	year?: string;
	genre?: string[];
	style?: string[];
	format?: string[];
	thumb?: string;
	cover_image?: string;
	master_id?: number;
	barcode?: string[];
}

export interface DiscogsSearchResponse {
	pagination: {
		page: number;
		pages: number;
		per_page: number;
		items: number;
	};
	results: DiscogsSearchResult[];
}

export interface DiscogsReleaseArtist {
	name: string;
	id: number;
}

export interface DiscogsReleaseFormat {
	name: string;
	qty?: string;
	descriptions?: string[];
}

export interface DiscogsReleaseImage {
	type: string;
	uri: string;
}

export interface DiscogsRelease {
	id: number;
	title: string;
	artists: DiscogsReleaseArtist[];
	year?: number;
	genres?: string[];
	styles?: string[];
	formats?: DiscogsReleaseFormat[];
	images?: DiscogsReleaseImage[];
	master_id?: number;
}
