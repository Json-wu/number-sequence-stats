import {getCatalog} from "@/lib/catalog";
import {HomeDashboard} from "@/components/home-dashboard";
export const dynamic="force-dynamic";
export default async function HomePage(){return <HomeDashboard initialCatalog={await getCatalog()}/>;}
