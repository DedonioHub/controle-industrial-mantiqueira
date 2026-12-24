import logo from './mantiqueira.webp'
export default function BrandLogo({compact=false}:{compact?:boolean}){
  return <img src={logo} className={compact?'brand-logo compact':'brand-logo'} alt="Mantiqueira Pet"/>
}
