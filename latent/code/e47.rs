fn main(){let w=|m:i32|(-2..3).flat_map(|a|(-2..3).flat_map(move|b|(-2..3).map(move|c|a+b+c))).filter(|s|*s==m).count() as i32;
println!("{}",(0..7).filter(|j|(j*(j+1)-18i32).pow(2)==144).map(|j|(2*j+1)*(w(j)-w(j+1))).sum::<i32>());}
