import type { Metadata } from 'next';
import { Marcellus } from 'next/font/google';
import PalmsContent, { type Faq } from './the-palm-springs/PalmsContent';

const marcellus = Marcellus({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-marcellus' });

const title = 'Palm Springs by Nakheel | Villas & Townhouses from AED 3.8M';
const description =
  'Palm Springs by Nakheel, Dubai: 3 to 5 bedroom townhouses and villas near Palm Jebel Ali from AED 3.8M. 60/40 payment plan, handover estimated October 2030.';
const path = '/';

// Relative URLs resolve against `metadataBase` in your root layout.
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: path },
  openGraph: {
    title,
    description,
    url: path,
    type: 'website',
    images: [{ url: '/the-palm-springs/villa.webp', width: 1376, height: 768, alt: 'Villa with garden and pool' }],
  },
  twitter: { card: 'summary_large_image', title, description },
};

const faqs: Faq[] = [
  {
    q: 'What is Palm Springs by Nakheel?',
    a: 'A 382-hectare community of townhouses and villas in Dubai. It has 15 neighbourhoods set around Canyon Park and two clubs, with more than 30% open space.',
  },
  {
    q: 'Where is it?',
    a: 'Beside Sheikh Zayed Road and Al Maktoum Airport Street, near Palm Jebel Ali. The drive to Palm Jebel Ali takes about 14 minutes, and to DWC Airport about 23 minutes.',
  },
  {
    q: 'Which homes can I buy?',
    a: 'Aliso townhouses with 3 or 4 bedrooms, and Rancho villas with 4 or 5 bedrooms. There are five home types in total.',
  },
  {
    q: 'How big are the homes?',
    a: 'Townhouses range from 2,328.6 to 3,115.4 sq ft. Villas are 4,041.4 sq ft with 4 bedrooms and 4,921.4 sq ft with 5 bedrooms.',
  },
  {
    q: 'What is the starting price?',
    a: 'Townhouses start from AED 3.8M and villas from AED 7.0M. Prices and availability can change, so ask us for the current list.',
  },
  {
    q: 'How does the payment plan work?',
    a: 'It is a 60/40 plan. You pay 10% on booking, 50% in six instalments from April 2027 to May 2029, and 40% on handover.',
  },
  {
    q: 'When is handover?',
    a: 'Construction is estimated to finish in October 2030.',
  },
  {
    q: 'What is at Thousand Palms Country Club?',
    a: 'Restaurants, a gym, an event lawn, a beach pool with a sand beach, a kids’ pool and a splash pad.',
  },
  {
    q: 'Will there be a metro station?',
    a: 'A station is planned next to the community on the Red Line extension. Etihad Rail’s Al Yalayis station is also close.',
  },
  {
    q: 'How do I register my interest?',
    a: 'Fill in the form on this page. It is free, and you do not have to buy.',
  },
];

export default function Home() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <div className={marcellus.variable}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <PalmsContent faqs={faqs} />
    </div>
  );
}
