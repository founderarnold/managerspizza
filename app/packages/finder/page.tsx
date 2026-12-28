import Finder from "./Finder";
export const metadata = { title: "Find a pizza business package" };
export default function Page() {
  return (
    <div className="container-x py-8">
      <p className="eyebrow">Start a pizza business</p>
      <h1 className="mt-2 text-4xl font-bold">Which setup fits you?</h1>
      <p className="mt-3 mb-6">
        Choose the closest match. You can change your answers before requesting a consultation.
      </p>
      <Finder />
    </div>
  );
}
