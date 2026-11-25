/** Demo customers created by `npm run db:seed:demo` and signed in as by the e2e tests. */
export interface DemoReview {
	productId: string;
	rating: number;
	title: string;
	body: string;
}

export interface DemoCustomer {
	name: string;
	email: string;
	/** Products in the customer's fulfilled order. */
	bought: string[];
	reviews: DemoReview[];
}

export const DEMO_CUSTOMERS: DemoCustomer[] = [
	{
		// The customer to sign in as during a demo: has bought and reviewed the Classic Cat's Eye, and has bought the
		// Bumblebee Shooter without reviewing it yet.
		name: 'Ada Lovelace',
		email: 'ada.demo@example.com',
		bought: ['classic-cats-eye', 'bumblebee-shooter'],
		reviews: [
			{
				productId: 'classic-cats-eye',
				rating: 5,
				title: 'Exactly like the ones I had as a child',
				body: 'Bright, perfectly round and they roll true. Bought a second bag for my nephew.',
			},
		],
	},
	{
		name: 'Grace Hopper',
		email: 'grace.demo@example.com',
		bought: ['classic-cats-eye', 'dichroic-nebula', 'sulphide-fox'],
		reviews: [
			{
				productId: 'classic-cats-eye',
				rating: 4,
				title: 'Great value starter marbles',
				body: 'A couple had tiny bubbles in the glass, but for the price they are excellent.',
			},
			{
				productId: 'dichroic-nebula',
				rating: 5,
				title: 'Stunning in sunlight',
				body: 'The colours shift as you turn it. It lives on my desk now rather than in a game.',
			},
		],
	},
	{
		name: 'Alan Turing',
		email: 'alan.demo@example.com',
		bought: ['classic-cats-eye', 'millefiori-garden'],
		reviews: [
			{
				productId: 'classic-cats-eye',
				rating: 3,
				title: 'Fine, but smaller than I expected',
				body: 'Check the size option before you buy. The 16mm ones are quite small for shooting.',
			},
			{
				productId: 'millefiori-garden',
				rating: 5,
				title: 'Beautiful craftsmanship',
				body: 'Every flower in the cane is crisp. Well packed, too.',
			},
		],
	},
];

/** The customer to sign in as during a demo. */
export const DEMO_CUSTOMER = DEMO_CUSTOMERS[0];
